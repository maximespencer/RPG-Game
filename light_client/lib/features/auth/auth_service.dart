import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../shared/config/server_config.dart';
import 'auth_service_exception.dart';
import 'avatar_selection.dart';
import 'registration_result.dart';
import 'registration_rules.dart';
import 'user_profile.dart';
import 'session_presence.dart';

/// What changed after an avatar update: a predefined pick clears any custom
/// photo (both fields null), so [avatar] is the one to apply; an uploaded
/// photo only ever changes the custom path/URL, leaving the predefined
/// fallback as whatever it already was (so [avatar] stays null here).
typedef AvatarUpdateResult = ({
  String? avatar,
  String? customAvatarPath,
  String? customAvatarUrl,
});

/// Use one instance for the application's registration/login/logout operations.
/// Supabase owns the tokens; this service tracks only a confirmed claim.
class AuthService {
  AuthService({
    SupabaseClient? client,
    this._rollbackClient,
    String? serverBaseUrl,
    SessionPresence? presence,
  }) : _client = client ?? Supabase.instance.client,
       _presence = presence ?? SocketSessionPresence(baseUrl: serverBaseUrl),
       _serverBaseUrl = (serverBaseUrl ?? serverUrl).replaceFirst(
         RegExp(r'/+$'),
         '',
       );

  final SupabaseClient _client;
  final SessionPresence _presence;
  bool _presenceStarted = false;
  static const _cleanupTimeout = Duration(seconds: 10);
  // An injected client belongs to its caller. Otherwise http.delete manages
  // a short-lived client, so this service creates no extra persistent resource.
  final http.Client? _rollbackClient;
  final String _serverBaseUrl;
  String? _claimedUserId;
  bool _operationInProgress = false;

  /// Observe session loss without treating the SDK's premature signedIn event
  /// (also emitted during registration) as an application login.
  Stream<void> get signedOut => _client.auth.onAuthStateChange
      .where((event) => event.event == AuthChangeEvent.signedOut)
      .map((_) {
        _claimedUserId = null;
        _presenceStarted = false;
        _presence.stop();
      });

  Stream<AuthErrorCode> get interruptions => _presence.interruptions;

  /// Read on demand so socket joins use the SDK's latest refreshed token.
  String? get accessToken => _client.auth.currentSession?.accessToken;

  void dispose() => _presence.dispose();

  Future<bool> checkEmailAvailable(String email) async {
    if (!RegistrationRules.isEmailValid(email)) {
      throw const AuthServiceException(AuthErrorCode.invalidEmail);
    }
    return _checkAvailability('check_email_available', {'p_email': email});
  }

  Future<bool> checkUsernameAvailable(String username) async {
    if (!RegistrationRules.isUsernameValid(username)) {
      throw const AuthServiceException(AuthErrorCode.invalidUsername);
    }
    return _checkAvailability('check_username_available', {
      'p_username': username,
    });
  }

  Future<bool> _checkAvailability(
    String function,
    Map<String, dynamic> params,
  ) async {
    try {
      final available = await _client.rpc(function, params: params);
      if (available is! bool) {
        throw const AuthServiceException(AuthErrorCode.serverError);
      }
      return available;
    } catch (error) {
      // A failed check must never be presented as an existing account.
      throw _mapError(error);
    }
  }

  Future<RegistrationResult> register({
    required String email,
    required String username,
    required String password,
    required String passwordConfirmation,
    required AvatarSelection avatar,
  }) async {
    _ensureIdle();
    if (_client.auth.currentSession != null) {
      throw const AuthServiceException(AuthErrorCode.alreadyLoggedIn);
    }
    RegistrationRules.validate(
      email: email,
      username: username,
      password: password,
      passwordConfirmation: passwordConfirmation,
      avatar: avatar,
    );

    _operationInProgress = true;
    var signupStarted = false;
    var accountMayExist = false;
    String? accessToken;
    String? uploadedAvatarPath;
    try {
      if (!await checkEmailAvailable(email)) {
        throw const AuthServiceException(AuthErrorCode.emailAlreadyUsed);
      }
      if (!await checkUsernameAvailable(username)) {
        throw const AuthServiceException(AuthErrorCode.usernameAlreadyUsed);
      }
      signupStarted = true;
      final response = await _client.auth.signUp(
        email: email,
        password: password,
      );
      final user = response.user;
      accessToken = response.session?.accessToken;
      // Supabase can conceal an existing email behind an obfuscated user.
      if (accessToken == null && user?.identities?.isEmpty == true) {
        throw const AuthServiceException(AuthErrorCode.emailAlreadyUsed);
      }
      accountMayExist = true;
      if (user == null) {
        throw const AuthServiceException(AuthErrorCode.serverError);
      }
      if (accessToken == null) {
        // Without a JWT, RLS prevents insertion and Nest cannot authorize
        // rollback. Do not pretend this is a complete, usable account.
        throw const AuthServiceException(AuthErrorCode.emailNotConfirmed);
      }

      // profiles.avatar is NOT NULL: a captured photo still needs a
      // predefined fallback stored there. Rendering prefers
      // custom_avatar_path when it is set (separate step).
      var storedAvatar = RegistrationRules.avatars.first;
      if (avatar case PredefinedAvatar(:final path)) {
        storedAvatar = path;
      } else if (avatar case CapturedAvatar(:final bytes)) {
        final path = '${user.id}/avatar.jpg';
        try {
          await _client.storage
              .from('avatars')
              .uploadBinary(
                path,
                bytes,
                fileOptions: const FileOptions(
                  contentType: 'image/jpeg',
                  upsert: true,
                ),
              );
        } catch (_) {
          throw const AuthServiceException(AuthErrorCode.avatarUploadFailed);
        }
        uploadedAvatarPath = path;
      }

      try {
        await _client.from('profiles').insert({
          'id': user.id,
          'username': username,
          'avatar': storedAvatar,
          'custom_avatar_path': uploadedAvatarPath,
        });
      } on PostgrestException catch (error) {
        if (error.code == '23505' &&
            error.message.contains('profiles_username_active_unique_idx')) {
          throw const AuthServiceException(AuthErrorCode.usernameAlreadyUsed);
        }
        throw const AuthServiceException(AuthErrorCode.profileCreationFailed);
      }
      final cleanupFailure = await _closeSession();
      return RegistrationResult(
        profile: UserProfile(
          id: user.id,
          username: username,
          avatar: storedAvatar,
          isOnline: false,
          customAvatarPath: uploadedAvatarPath,
          customAvatarUrl: uploadedAvatarPath == null
              ? null
              : _client.storage
                    .from('avatars')
                    .getPublicUrl(uploadedAvatarPath),
        ),
        cleanupCode: cleanupFailure?.code,
      );
    } catch (error) {
      final failure = _mapError(error);
      AuthErrorCode? rollbackCode;
      if (uploadedAvatarPath != null) {
        // Best-effort: the account rollback below removes the auth user
        // regardless, but nothing else would ever clean up this object.
        try {
          await _client.storage.from('avatars').remove([uploadedAvatarPath]);
        } catch (_) {}
      }
      if (accessToken != null) {
        try {
          await _deleteServerAccount(accessToken);
          accountMayExist = false;
        } catch (rollbackError) {
          rollbackCode = _mapError(rollbackError).code;
        }
      } else if (signupStarted &&
          (failure.code == AuthErrorCode.networkError ||
              failure.code == AuthErrorCode.serverError)) {
        // A lost signup response cannot establish whether Auth created a user.
        accountMayExist = true;
      }
      final cleanupFailure = await _closeSession();
      throw RegistrationException(
        failure.code,
        accountMayExist: accountMayExist,
        rollbackCode: rollbackCode,
        cleanupCode: cleanupFailure?.code,
      );
    } finally {
      _operationInProgress = false;
    }
  }

  /// The server-side half of account removal: deletes the Supabase auth user
  /// itself. Used both to roll back a failed registration and, once signed
  /// in, by [deleteAccount].
  Future<void> _deleteServerAccount(String accessToken) async {
    final uri = Uri.parse('$_serverBaseUrl/api/auth/delete-account');
    final headers = {'Authorization': 'Bearer $accessToken'};
    final response = await (_rollbackClient != null
        ? _rollbackClient.delete(uri, headers: headers)
        : http.delete(uri, headers: headers));
    if (response.statusCode != 204) {
      throw const AuthServiceException(AuthErrorCode.serverError);
    }
  }

  Future<UserProfile> login({
    required String identifier,
    required String password,
  }) async {
    _ensureIdle();
    // Do not overwrite or clean up a session that predates this attempt.
    if (_client.auth.currentSession != null) {
      throw const AuthServiceException(AuthErrorCode.alreadyLoggedIn);
    }
    if (identifier.isEmpty || password.isEmpty) {
      throw const AuthServiceException(AuthErrorCode.invalidCredentials);
    }

    _operationInProgress = true;
    try {
      final resolvedEmail = await _client.rpc(
        'resolve_login_email',
        params: {'p_identifier': identifier},
      );
      if (resolvedEmail != null && resolvedEmail is! String) {
        throw const AuthServiceException(AuthErrorCode.serverError);
      }
      final response = await _client.auth.signInWithPassword(
        email: resolvedEmail as String? ?? identifier,
        password: password,
      );
      final session = response.session;
      if (session == null) {
        throw const AuthServiceException(AuthErrorCode.serverError);
      }

      await _claimSession();
      _claimedUserId = session.user.id;
      await _presence.start(session.accessToken);
      _presenceStarted = true;
      final profile = await _loadProfile(session.user.id);
      if (!_presence.connected) {
        throw const AuthServiceException(AuthErrorCode.networkError);
      }
      // Email is not a `profiles` column - it lives only in Supabase's own auth user.
      return profile.copyWith(email: _client.auth.currentUser?.email);
    } catch (error) {
      final failure = _mapError(error);
      final cleanupFailure = await _closeSession();
      throw AuthServiceException(
        failure.code,
        cleanupCode: cleanupFailure?.code,
      );
    } finally {
      _operationInProgress = false;
    }
  }

  /// Persists the chosen theme on the caller's own profile row so it follows
  /// the account to any other client. [theme] must be one of the predefined
  /// options ('dark', 'light'); the column's check constraint also enforces this.
  Future<void> updateTheme(String theme) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client.from('profiles').update({'theme': theme}).eq('id', userId);
    } catch (error) {
      throw _mapError(error);
    }
  }

  /// Persists the chosen language on the caller's own profile row so it
  /// follows the account to any other client. [language] must be one of the
  /// predefined options ('fr', 'en'); the column's check constraint also
  /// enforces this.
  Future<void> updateLanguage(String language) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client
          .from('profiles')
          .update({'language': language})
          .eq('id', userId);
    } catch (error) {
      throw _mapError(error);
    }
  }

  /// Persists the light client tutorial's progress on the caller's own profile
  /// row so it follows the account to any other device (SRS 3.10.1.17-19).
  /// [step] is a step id (see `TutorialStep`), never an index.
  Future<void> updateTutorialProgress({
    required String step,
    required bool completed,
  }) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client
          .from('profiles')
          .update({'tutorial_step': step, 'tutorial_completed': completed})
          .eq('id', userId);
    } catch (error) {
      throw _mapError(error);
    }
  }

  /// Equips a username color bought in the boutique (a name-color item id),
  /// or the default color with null. The database refuses a color the account
  /// does not own (migration 0012).
  Future<void> updateNameColor(String? nameColor) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client
          .from('profiles')
          .update({'name_color': nameColor})
          .eq('id', userId);
    } catch (error) {
      throw _mapError(error);
    }
  }

  /// Renames the caller's own account. The `profiles.username` unique index
  /// is the final word on availability — a caller should still check with
  /// [checkUsernameAvailable] first for immediate feedback.
  Future<void> updateUsername(String username) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client
          .from('profiles')
          .update({'username': username})
          .eq('id', userId);
    } on PostgrestException catch (error) {
      if (error.code == '23505' &&
          error.message.contains('profiles_username_active_unique_idx')) {
        throw const AuthServiceException(AuthErrorCode.usernameAlreadyUsed);
      }
      throw _mapError(error);
    } catch (error) {
      throw _mapError(error);
    }
  }

  /// Switches to a predefined avatar, clearing any custom photo that was
  /// active — `profiles.avatar` is NOT NULL, so this is also the fallback a
  /// later captured photo renders behind until it loads. [previousCustomAvatarPath]
  /// (if any) is removed from Storage only once the swap is safe.
  Future<AvatarUpdateResult> updateAvatarPredefined(
    String avatarPath, {
    String? previousCustomAvatarPath,
  }) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client
          .from('profiles')
          .update({'avatar': avatarPath, 'custom_avatar_path': null})
          .eq('id', userId);
    } catch (error) {
      throw _mapError(error);
    }
    if (previousCustomAvatarPath != null) {
      // Best-effort: the swap already succeeded; losing the old photo isn't
      // worth failing this operation over.
      await _client.storage
          .from('avatars')
          .remove([previousCustomAvatarPath])
          .catchError((_) => <FileObject>[]);
    }
    return (avatar: avatarPath, customAvatarPath: null, customAvatarUrl: null);
  }

  /// Uploads a captured photo and makes it the account's active avatar.
  /// [previousCustomAvatarPath] (if any) is removed from Storage only once
  /// the swap is safe, so a failed upload never leaves the account without a
  /// working avatar.
  Future<AvatarUpdateResult> updateAvatarUploaded(
    Uint8List bytes, {
    String? previousCustomAvatarPath,
  }) async {
    final userId = _client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    // A unique key per upload: reusing a fixed path would keep the same
    // public URL after a replacement, and browsers would keep serving the
    // old cached image for it.
    final path = '$userId/avatar-${DateTime.now().microsecondsSinceEpoch}.jpg';
    try {
      await _client.storage
          .from('avatars')
          .uploadBinary(
            path,
            bytes,
            fileOptions: const FileOptions(
              contentType: 'image/jpeg',
              upsert: true,
            ),
          );
    } catch (_) {
      throw const AuthServiceException(AuthErrorCode.avatarUploadFailed);
    }
    try {
      await _client
          .from('profiles')
          .update({'custom_avatar_path': path})
          .eq('id', userId);
    } catch (error) {
      await _client.storage
          .from('avatars')
          .remove([path])
          .catchError((_) => <FileObject>[]);
      throw _mapError(error);
    }
    if (previousCustomAvatarPath != null) {
      // Best-effort: the swap already succeeded: losing the old photo isn't
      // worth failing this operation over.
      await _client.storage
          .from('avatars')
          .remove([previousCustomAvatarPath])
          .catchError((_) => <FileObject>[]);
    }
    return (
      avatar: null,
      customAvatarPath: path,
      customAvatarUrl: _client.storage.from('avatars').getPublicUrl(path),
    );
  }

  Future<void> updatePassword(String newPassword) async {
    try {
      await _client.auth.updateUser(UserAttributes(password: newPassword));
    } catch (error) {
      throw _mapError(error);
    }
  }

  // Goes through our own server (not Supabase directly): Supabase's own email-change
  // flow requires clicking a confirmation link before the address actually changes,
  // which this app has no use for. Our server uses the admin client to force-confirm
  // it instead, the same way _deleteServerAccount uses it for an operation the
  // client's own session isn't allowed to do directly.
  Future<void> updateEmail(String newEmail) async {
    final session = _client.auth.currentSession;
    if (session == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    final uri = Uri.parse('$_serverBaseUrl/api/auth/email');
    final headers = {
      'Authorization': 'Bearer ${session.accessToken}',
      'Content-Type': 'application/json',
    };
    final body = jsonEncode({'email': newEmail});
    final response = await (_rollbackClient != null
        ? _rollbackClient.patch(uri, headers: headers, body: body)
        : http.patch(uri, headers: headers, body: body));
    if (response.statusCode != 204) {
      throw const AuthServiceException(AuthErrorCode.serverError);
    }
  }

  /// Soft-deletes the profile, then asks the server to remove the Supabase
  /// auth user itself (the same endpoint a failed registration rolls back
  /// with), and finally signs out locally. Mirrors the heavy client's
  /// confirmDelete flow.
  Future<void> deleteAccount() async {
    final session = _client.auth.currentSession;
    if (session == null) {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
    try {
      await _client.rpc('soft_delete_own_profile');
    } catch (error) {
      throw _mapError(error);
    }
    await _deleteServerAccount(session.accessToken);
    final failure = await _closeSession();
    if (failure != null) throw failure;
  }

  Future<void> logout() async {
    _ensureIdle();
    _operationInProgress = true;
    try {
      final failure = await _closeSession();
      if (failure != null) throw failure;
    } finally {
      _operationInProgress = false;
    }
  }

  Future<void> _claimSession() async {
    try {
      // Use the existing RPC without relying on a UUID or void return value.
      await _client.rpc('claim_session');
    } on PostgrestException catch (error) {
      if (error.message == 'ACCOUNT_ALREADY_ONLINE') {
        throw const AuthServiceException(AuthErrorCode.alreadyLoggedIn);
      }
      if (error.message == 'PROFILE_UNAVAILABLE') {
        throw const AuthServiceException(AuthErrorCode.profileUnavailable);
      }
      rethrow;
    }
  }

  Future<UserProfile> _loadProfile(String userId) async {
    try {
      // is_online is a computed field (migration 0004), not a stored column:
      // it asks the session lease on every read, so it cannot be stale. Like
      // any computed field it is only returned when named in the select.
      final data = await _client
          .from('profiles')
          .select(
            'id, username, avatar, is_online, custom_avatar_path, theme, language, '
            'name_color, tutorial_step, tutorial_completed',
          )
          .eq('id', userId)
          .single();
      final customPath = data['custom_avatar_path'] as String?;
      final profile = UserProfile.fromJson(
        data,
        customAvatarUrl: customPath == null
            ? null
            : _client.storage.from('avatars').getPublicUrl(customPath),
      );
      if (profile.id != userId || !profile.isOnline) {
        throw const AuthServiceException(AuthErrorCode.profileUnavailable);
      }
      return profile;
    } on PostgrestException catch (error) {
      if (error.code == 'PGRST116') {
        throw const AuthServiceException(AuthErrorCode.profileUnavailable);
      }
      rethrow;
    } on FormatException {
      throw const AuthServiceException(AuthErrorCode.profileUnavailable);
    }
  }

  Future<AuthServiceException?> _closeSession() async {
    AuthServiceException? failure;
    try {
      if (_claimedUserId != null &&
          (!_presenceStarted || _presence.connected) &&
          _client.auth.currentSession?.user.id == _claimedUserId) {
        // Release before signOut: the RPC needs the current user's JWT.
        // After a detected interruption, the server owns the delayed release.
        await _client.rpc('release_session').timeout(_cleanupTimeout);
      }
    } catch (error) {
      failure = _mapError(error);
    } finally {
      _claimedUserId = null;
      _presenceStarted = false;
      _presence.stop();
      try {
        if (_client.auth.currentSession != null) {
          // A refused claim must never release another client's reservation
          // or revoke its Supabase session. The SDK clears local tokens even
          // when the remote sign-out request fails.
          await _client.auth
              .signOut(scope: SignOutScope.local)
              .timeout(_cleanupTimeout);
        }
      } catch (error) {
        failure ??= _mapError(error);
      }
    }
    return failure;
  }

  void _ensureIdle() {
    if (_operationInProgress) {
      throw const AuthServiceException(AuthErrorCode.operationInProgress);
    }
  }

  AuthServiceException _mapError(Object error) {
    if (error is AuthServiceException) return error;
    if (error is http.ClientException || error is TimeoutException) {
      return const AuthServiceException(AuthErrorCode.networkError);
    }
    if (error is AuthRetryableFetchException && error.statusCode == null) {
      return const AuthServiceException(AuthErrorCode.networkError);
    }
    if (error is AuthException) {
      if (error.code == 'user_already_exists' ||
          error.code == 'email_exists' ||
          (error.code == null &&
              error.message.toLowerCase().contains('already registered'))) {
        return const AuthServiceException(AuthErrorCode.emailAlreadyUsed);
      }
      if (error.code == 'weak_password' || error is AuthWeakPasswordException) {
        return const AuthServiceException(AuthErrorCode.invalidPassword);
      }
      if (error.code == 'email_address_invalid') {
        return const AuthServiceException(AuthErrorCode.invalidEmail);
      }
      if (error.code == 'invalid_credentials' ||
          (error.code == null &&
              error.message == 'Invalid login credentials')) {
        return const AuthServiceException(AuthErrorCode.invalidCredentials);
      }
      if (error.code == 'email_not_confirmed') {
        return const AuthServiceException(AuthErrorCode.emailNotConfirmed);
      }
    }
    return const AuthServiceException(AuthErrorCode.serverError);
  }
}
