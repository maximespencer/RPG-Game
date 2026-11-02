import 'dart:async';

import 'package:flutter/foundation.dart';

import 'auth_service.dart';
import 'auth_service_exception.dart';
import 'avatar_selection.dart';
import 'user_profile.dart';
import 'registration_result.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';

enum AuthStatus { unauthenticated, authenticating, authenticated }

/// Application access depends on a completed login, not just a Supabase token.
class AuthState extends ChangeNotifier {
  AuthState({required this._service, AppSocket? socket})
    : _socket = socket ?? AppSocket.instance {
    _subscription = _service.signedOut.listen(
      (_) {
        // deleteAccount()'s own signOut (inside AuthService.deleteAccount)
        // fires this same stream while it is still awaited: that is an
        // intentional, already-handled exit, not a surprise session loss.
        if (_disposed || !isAuthenticated || _isDeletingAccount) return;
        _error = const AuthServiceException(AuthErrorCode.sessionExpired);
        _revokeAccess();
        notifyListeners();
      },
      // A transient refresh transport error is not a signed-out event.
      onError: (Object _) {},
    );
    _interruptions = _service.interruptions.listen((reason) {
      // Deleting the account ends its session lease on purpose: the server's
      // report of it must not replace "account deleted".
      if (_disposed || !isAuthenticated || _isDeletingAccount) return;
      unawaited(logout(interruption: reason));
    });
  }

  final AuthService _service;
  final AppSocket _socket;
  late final StreamSubscription<void> _subscription;
  late final StreamSubscription<AuthErrorCode> _interruptions;
  final _nameColorSaved = StreamController<String?>.broadcast(sync: true);
  AuthStatus _status = AuthStatus.unauthenticated;
  UserProfile? _user;
  AuthServiceException? _error;
  Future<UserProfile>? _pendingLogin;
  bool _isSigningOut = false;
  bool _loggedOutNotice = false;
  bool _isRegistering = false;
  bool _isDeletingAccount = false;
  bool _accountDeletedNotice = false;
  bool _disposed = false;
  int _attempt = 0;
  int _sessionRevision = 0;

  AuthStatus get status => _status;

  /// The username effect, each time one is saved on the account (null for
  /// none). [user] changes before the save; this only once it succeeded.
  Stream<String?> get nameColorSaved => _nameColorSaved.stream;
  UserProfile? get user => _user;
  String? get accessToken => isAuthenticated ? _service.accessToken : null;
  AuthServiceException? get error => _error;
  bool get isAuthenticated => _status == AuthStatus.authenticated;
  bool get isSigningOut => _isSigningOut;
  bool get isRegistering => _isRegistering;
  bool get isDeletingAccount => _isDeletingAccount;
  bool get isBusy =>
      _status == AuthStatus.authenticating ||
      _isSigningOut ||
      _isRegistering ||
      _isDeletingAccount;

  /// Replaces the entire navigation stack at every access boundary, including
  /// a logout/login pair completed before the next Flutter frame.
  int get sessionRevision => _sessionRevision;

  /// True once a logout the user asked for has completed, until the entry page
  /// has confirmed it with [consumeLoggedOutNotice].
  bool get hasLoggedOutNotice => _loggedOutNotice && !_isSigningOut;

  void consumeLoggedOutNotice() => _loggedOutNotice = false;

  /// True once account deletion has completed, until the entry page has
  /// confirmed it with [consumeAccountDeletedNotice]. Deletion drops the
  /// whole navigation stack back to the entry page (same mechanism as
  /// logout), so there is no account page left to show its own confirmation.
  bool get hasAccountDeletedNotice =>
      _accountDeletedNotice && !_isDeletingAccount;

  void consumeAccountDeletedNotice() => _accountDeletedNotice = false;

  /// Applies the theme locally right away, then persists it on the account so
  /// it follows the user to any other client. Reverts on failure.
  Future<bool> updateTheme(String theme) async {
    if (_disposed || !isAuthenticated) return false;
    final previous = _user;
    _user = _user?.copyWith(theme: theme);
    notifyListeners();
    try {
      await _service.updateTheme(theme);
      return true;
    } catch (_) {
      if (!_disposed) {
        _user = previous;
        notifyListeners();
      }
      return false;
    }
  }

  /// Applies the language locally right away, then persists it on the account
  /// so it follows the user to any other client. Reverts on failure. Does not
  /// touch [AppLocale]: the caller (AccountPage) applies that itself, since
  /// AuthState has no notion of it (language must also work pre-auth).
  Future<bool> updateLanguage(String language) async {
    if (_disposed || !isAuthenticated) return false;
    final previous = _user;
    _user = _user?.copyWith(language: language);
    notifyListeners();
    try {
      await _service.updateLanguage(language);
      return true;
    } catch (_) {
      if (!_disposed) {
        _user = previous;
        notifyListeners();
      }
      return false;
    }
  }

  /// Applies the tutorial progress locally right away, then persists it on the
  /// account. Unlike theme/language it does not revert on failure: while the
  /// tutorial is open the local step is the truth, and the next save carries
  /// it again.
  Future<bool> updateTutorialProgress({
    required String step,
    required bool completed,
  }) async {
    if (_disposed || !isAuthenticated) return false;
    _user = _user?.copyWith(tutorialStep: step, tutorialCompleted: completed);
    notifyListeners();
    try {
      await _service.updateTutorialProgress(step: step, completed: completed);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Applies the username color locally right away, then persists it on the
  /// account. Reverts on failure (e.g. a color the account does not own).
  Future<bool> updateNameColor(String? nameColor) async {
    if (_disposed || !isAuthenticated) return false;
    final previous = _user;
    _user = _user?.copyWith(
      nameColor: nameColor,
      clearNameColor: nameColor == null,
    );
    notifyListeners();
    try {
      await _service.updateNameColor(nameColor);
      if (!_disposed) _nameColorSaved.add(nameColor);
      return true;
    } catch (_) {
      if (!_disposed) {
        _user = previous;
        notifyListeners();
      }
      return false;
    }
  }

  /// Applies the new username locally right away, then persists it on the
  /// account. Reverts on failure (e.g. taken in the meantime).
  Future<bool> updateUsername(String username) async {
    if (_disposed || !isAuthenticated) return false;
    final previous = _user;
    _user = _user?.copyWith(username: username);
    notifyListeners();
    try {
      await _service.updateUsername(username);
      _socket.emit(SocketEvents.profileIdentityChanged);
      return true;
    } catch (_) {
      if (!_disposed) {
        _user = previous;
        notifyListeners();
      }
      return false;
    }
  }

  /// Applies the new email locally right away, then persists it on the
  /// account. Reverts on failure (e.g. taken in the meantime).
  Future<bool> updateEmail(String email) async {
    if (_disposed || !isAuthenticated) return false;
    final previous = _user;
    _user = _user?.copyWith(email: email);
    notifyListeners();
    try {
      await _service.updateEmail(email);
      return true;
    } catch (_) {
      if (!_disposed) {
        _user = previous;
        notifyListeners();
      }
      return false;
    }
  }

  /// Persists a new avatar (predefined or just-captured) on the account and
  /// updates the local profile to match on success. Unlike theme/language,
  /// this is not applied optimistically first: a predefined pick has nothing
  /// worth previewing early, and a captured photo has no URL to show until
  /// the upload actually completes — the caller (AccountPage) shows its own
  /// local preview meanwhile.
  Future<bool> updateAvatar(AvatarSelection avatar) async {
    if (_disposed || !isAuthenticated) return false;
    final previousCustomPath = _user?.customAvatarPath;
    try {
      final result = switch (avatar) {
        PredefinedAvatar(:final path) => await _service.updateAvatarPredefined(
          path,
          previousCustomAvatarPath: previousCustomPath,
        ),
        CapturedAvatar(:final bytes) => await _service.updateAvatarUploaded(
          bytes,
          previousCustomAvatarPath: previousCustomPath,
        ),
      };
      if (_disposed) return false;
      _user = _user?.copyWith(
        avatar: result.avatar,
        customAvatarPath: result.customAvatarPath,
        customAvatarUrl: result.customAvatarUrl,
        clearCustomAvatar: result.avatar != null,
      );
      notifyListeners();
      _socket.emit(SocketEvents.profileIdentityChanged);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// No local profile field mirrors the password, so there is nothing to
  /// apply optimistically or revert.
  Future<bool> updatePassword(String newPassword) async {
    if (_disposed || !isAuthenticated) return false;
    try {
      await _service.updatePassword(newPassword);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Permanently deletes the signed-in account, then drops access the same
  /// way [logout] does. The entry page shows the confirmation via
  /// [hasAccountDeletedNotice], since this clears the navigation stack before
  /// the caller (AccountPage) could show one itself.
  Future<bool> deleteAccount() async {
    if (_disposed || isBusy || !isAuthenticated) return false;
    _isDeletingAccount = true;
    notifyListeners();
    try {
      await _service.deleteAccount();
      if (_disposed) return false;
      _accountDeletedNotice = true;
      _revokeAccess();
      return true;
    } catch (error) {
      if (!_disposed) _error = _asAuthError(error);
      return false;
    } finally {
      _isDeletingAccount = false;
      if (!_disposed) notifyListeners();
    }
  }

  /// A fresh public form should not inherit errors from a previous attempt.
  void clearError() {
    if (_disposed || isBusy || _error == null) return;
    _error = null;
    notifyListeners();
  }

  Future<bool> checkEmailAvailable(String email) =>
      _service.checkEmailAvailable(email);
  Future<bool> checkUsernameAvailable(String username) =>
      _service.checkUsernameAvailable(username);

  Future<RegistrationResult?> register({
    required String email,
    required String username,
    required String password,
    required String passwordConfirmation,
    required AvatarSelection avatar,
  }) async {
    if (_disposed || isBusy || isAuthenticated) return null;
    _isRegistering = true;
    _error = null;
    notifyListeners();
    try {
      final result = await _service.register(
        email: email,
        username: username,
        password: password,
        passwordConfirmation: passwordConfirmation,
        avatar: avatar,
      );
      return _disposed ? null : result;
    } catch (error) {
      if (!_disposed) _error = _asAuthError(error);
      return null;
    } finally {
      _isRegistering = false;
      if (!_disposed) notifyListeners();
    }
  }

  Future<bool> login({
    required String identifier,
    required String password,
  }) async {
    if (_disposed || isBusy || isAuthenticated) return false;
    final attempt = ++_attempt;
    _error = null;
    _loggedOutNotice = false;
    _status = AuthStatus.authenticating;
    final pending = _service.login(identifier: identifier, password: password);
    _pendingLogin = pending;
    notifyListeners();
    try {
      final profile = await pending;
      if (_disposed || attempt != _attempt) return false;
      _user = profile;
      _status = AuthStatus.authenticated;
      _sessionRevision++;
      notifyListeners();
      return true;
    } catch (error) {
      if (_disposed || attempt != _attempt) return false;
      _error = _asAuthError(error);
      _user = null;
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return false;
    } finally {
      if (identical(_pendingLogin, pending)) _pendingLogin = null;
    }
  }

  /// [interruption] is the reason a session ended without the user asking.
  Future<void> logout({AuthErrorCode? interruption}) async {
    if (_disposed || _isSigningOut || _isRegistering) return;
    _isSigningOut = true;
    _error = interruption == null ? null : AuthServiceException(interruption);
    _loggedOutNotice = interruption == null && isAuthenticated;
    final pending = _pendingLogin;
    _revokeAccess();
    notifyListeners();
    try {
      // Do not overlap AuthService operations. A late successful login must be
      // cleaned up, never published back to the application after logout.
      if (pending != null) {
        try {
          await pending;
        } catch (_) {
          // AuthService already cleaned the failed login; still attempt logout.
        }
      }
      await _service.logout();
    } catch (error) {
      if (!_disposed) {
        _error = interruption != null
            ? AuthServiceException(
                interruption,
                cleanupCode: _asAuthError(error).code,
              )
            : _asAuthError(error);
        _loggedOutNotice = false;
      }
    } finally {
      _isSigningOut = false;
      if (!_disposed) notifyListeners();
    }
  }

  void _revokeAccess() {
    _attempt++;
    _sessionRevision++;
    _user = null;
    _status = AuthStatus.unauthenticated;
  }

  AuthServiceException _asAuthError(Object error) =>
      error is AuthServiceException
      ? error
      : const AuthServiceException(AuthErrorCode.serverError);

  @override
  void dispose() {
    _disposed = true;
    _attempt++;
    _subscription.cancel();
    _interruptions.cancel();
    _nameColorSaved.close();
    super.dispose();
  }
}
