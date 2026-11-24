import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../auth/auth_state.dart';
import 'friend_profile_changes.dart';
import 'friends_api.dart';
import 'friends_models.dart';

const friendSearchDebounce = Duration(milliseconds: 275);

class FriendsState extends ChangeNotifier {
  FriendsState({
    required AuthState auth,
    FriendsRepository? api,
    AppSocket? socket,
    FriendProfileChanges? profileChanges,
  }) : _auth = auth,
       _api = api ?? FriendsApi(accessToken: () => auth.accessToken),
       _ownsApi = api == null,
       _socket = socket ?? AppSocket.instance,
       _profileChanges = profileChanges ?? SupabaseFriendProfileChanges(),
       _ownsProfileChanges = profileChanges == null {
    _auth.addListener(_syncAccount);
    _syncAccount();
  }

  final AuthState _auth;
  final FriendsRepository _api;
  final bool _ownsApi;
  final AppSocket _socket;
  final FriendProfileChanges _profileChanges;
  final bool _ownsProfileChanges;

  FriendsSnapshot? snapshot;
  bool snapshotLoading = false;
  bool snapshotError = false;
  FriendsErrorCode? mutationError;
  FriendsChangeKind? changeNotice;
  String? changeNoticeUsername;
  List<FriendsToastNotification> toastNotifications = const [];

  List<FriendProfile> blockedUsers = const [];
  bool blocksLoading = false;
  bool blocksError = false;
  bool _blocksActive = false;
  int _blocksVersion = 0;

  Future<void> loadBlockedUsers() async {
    _blocksActive = true;
    final generation = _generation;
    final version = ++_blocksVersion;
    blocksLoading = true;
    blocksError = false;
    _notify();
    try {
      final users = await _api.getBlockedUsers();
      if (generation == _generation && version == _blocksVersion) {
        blockedUsers = users;
      }
    } catch (_) {
      if (generation == _generation && version == _blocksVersion) {
        blocksError = true;
      }
    } finally {
      if (generation == _generation && version == _blocksVersion) {
        blocksLoading = false;
        _notify();
      }
    }
  }

  Future<void> blockUser(String id) =>
      _runMutation('block', id, () => _api.blockUser(id));
  Future<void> unblockUser(String id) =>
      _runMutation('unblock', id, () => _api.unblockUser(id));

  String searchTerm = '';
  List<FriendSearchResult> searchResults = const [];
  bool searchLoading = false;
  bool searchError = false;
  bool searchActive = false;

  final Set<String> _pendingMutations = {};
  final Map<String, void Function(dynamic)> _socketHandlers = {};
  Timer? _searchTimer;
  String? _activeUserId;
  int _generation = 0;
  int _snapshotVersion = 0;
  int _searchVersion = 0;
  bool _hasConnected = false;
  bool _realtimeSubscribedOnce = false;
  bool _disposed = false;
  int _toastSequence = 0;

  int get pendingIncomingCount => snapshot?.incomingRequests.length ?? 0;

  bool isMutationPending(String kind, String id) =>
      _pendingMutations.contains('$kind:$id');

  Future<FriendsSnapshot?> refreshSnapshot() async {
    if (_activeUserId == null) return null;
    final generation = _generation;
    final version = ++_snapshotVersion;
    snapshotLoading = true;
    snapshotError = false;
    _notify();
    try {
      final result = await _api.getSnapshot();
      if (generation != _generation) return null;
      if (version == _snapshotVersion) snapshot = result;
      return result;
    } catch (_) {
      if (generation == _generation && version == _snapshotVersion) {
        snapshotError = true;
      }
      return null;
    } finally {
      if (generation == _generation && version == _snapshotVersion) {
        snapshotLoading = false;
        _notify();
      }
    }
  }

  Future<void> retrySnapshot() => refreshSnapshot();

  Future<void> sendRequest(String targetUserId) =>
      _runMutation('send', targetUserId, () => _api.sendRequest(targetUserId));

  Future<void> acceptRequest(String requestId) =>
      _runMutation('accept', requestId, () => _api.acceptRequest(requestId));

  Future<void> rejectRequest(String requestId) =>
      _runMutation('reject', requestId, () => _api.rejectRequest(requestId));

  Future<void> cancelRequest(String requestId) =>
      _runMutation('cancel', requestId, () => _api.cancelRequest(requestId));

  Future<void> removeFriend(String friendId) =>
      _runMutation('remove', friendId, () => _api.removeFriend(friendId));

  void setSearchTerm(String value) {
    searchTerm = value;
    _searchVersion++;
    _searchTimer?.cancel();
    searchError = false;
    if (value.trim().length < 2) {
      searchResults = const [];
      searchLoading = false;
      _notify();
      return;
    }
    if (!searchActive) {
      _notify();
      return;
    }
    searchLoading = true;
    _notify();
    _searchTimer = Timer(
      friendSearchDebounce,
      () => _performSearch(value.trim()),
    );
  }

  void activateSearch() {
    searchActive = true;
    _rerunCurrentSearch(showLoading: true);
  }

  void deactivateSearch() {
    if (!searchActive) return;
    searchActive = false;
    _searchVersion++;
    _searchTimer?.cancel();
    _searchTimer = null;
    searchLoading = false;
    _notify();
  }

  void clearMessages() {
    mutationError = null;
    changeNotice = null;
    changeNoticeUsername = null;
    _notify();
  }

  void dismissToastNotification(String id) {
    toastNotifications = List.unmodifiable(
      toastNotifications.where((notification) => notification.id != id),
    );
    _notify();
  }

  void _syncAccount() {
    final userId = _auth.user?.id;
    if (userId == _activeUserId) return;
    _stop();
    if (userId != null) _start(userId);
  }

  void _start(String userId) {
    _activeUserId = userId;
    final generation = _generation;
    _hasConnected = _socket.connected;
    _realtimeSubscribedOnce = false;
    _profileChanges.start(
      onChange: _onProfileChanged,
      onSubscribed: () {
        if (_realtimeSubscribedOnce) _onProfileChanged();
        _realtimeSubscribedOnce = true;
      },
    );
    _listen(SocketEvents.friendsChanged, (data) {
      if (data is Map && data['kind'] == 'presenceChanged') {
        unawaited(_handlePresenceChanged(generation));
        return;
      }
      final payload = _parseChange(data);
      if (payload != null && generation == _generation) {
        final silent =
            payload.$1 == FriendsChangeKind.blockingChanged &&
            data is Map &&
            data['silent'] == true;
        if (!silent) {
          changeNotice = payload.$1;
          changeNoticeUsername = payload.$1 == FriendsChangeKind.requestRejected
              ? snapshot?.outgoingRequests
                    .where((request) => request.id == payload.$2)
                    .firstOrNull
                    ?.profile
                    .username
              : null;
          _notify();
        }
        unawaited(_handleFriendsChanged(payload.$1, payload.$2, generation));
      }
    });
    _listen('connect', (_) {
      if (generation != _generation) return;
      if (_hasConnected) {
        unawaited(refreshSnapshot());
        if (_blocksActive) unawaited(loadBlockedUsers());
        if (searchActive) unawaited(_rerunCurrentSearch());
      }
      _hasConnected = true;
    });
    unawaited(refreshSnapshot());
  }

  // Any profile row changing (avatar, username, ...) is reason enough to
  // refresh: unfiltered, same trade-off search already made, just extended
  // to the whole login session instead of only while searching.
  void _onProfileChanged() {
    unawaited(refreshSnapshot());
    if (searchActive) unawaited(_rerunCurrentSearch());
  }

  Future<void> _handlePresenceChanged(int generation) async {
    final previouslyOfflineIds = snapshot?.friends
        .where((friend) => !friend.isOnline)
        .map((friend) => friend.id)
        .toSet();
    final refreshed = await refreshSnapshot();
    if (generation != _generation) return;
    if (previouslyOfflineIds != null && refreshed != null) {
      final newlyOnline = refreshed.friends.where(
        (friend) => friend.isOnline && previouslyOfflineIds.contains(friend.id),
      );
      if (newlyOnline.isNotEmpty) {
        toastNotifications = List.unmodifiable([
          ...toastNotifications,
          for (final friend in newlyOnline)
            FriendsToastNotification(
              kind: FriendsToastKind.friendOnline,
              id: 'friend-online-${friend.id}-${++_toastSequence}',
              username: friend.username,
            ),
        ]);
        _notify();
      }
    }
    if (searchActive) await _rerunCurrentSearch();
  }

  void _listen(String event, void Function(dynamic) handler) {
    _socketHandlers[event] = handler;
    _socket.on(event, handler);
  }

  (FriendsChangeKind, String?)? _parseChange(dynamic data) {
    if (data is! Map) return null;
    final map = data.cast<dynamic, dynamic>();
    final kind = switch (map['kind']) {
      'requestReceived' => FriendsChangeKind.requestReceived,
      'requestAccepted' => FriendsChangeKind.requestAccepted,
      'requestRejected' => FriendsChangeKind.requestRejected,
      'requestCancelled' => FriendsChangeKind.requestCancelled,
      'friendRemoved' => FriendsChangeKind.friendRemoved,
      'blockingChanged' => FriendsChangeKind.blockingChanged,
      _ => null,
    };
    if (kind == null) return null;
    final requestId = map['requestId'];
    if ((kind == FriendsChangeKind.requestReceived ||
            kind == FriendsChangeKind.requestRejected ||
            kind == FriendsChangeKind.requestCancelled) &&
        requestId is! String) {
      return null;
    }
    return (kind, requestId as String?);
  }

  Future<void> _handleFriendsChanged(
    FriendsChangeKind kind,
    String? requestId,
    int generation,
  ) async {
    final refreshed = await refreshSnapshot();
    if (generation != _generation) return;
    if (kind == FriendsChangeKind.blockingChanged) {
      toastNotifications = const [];
      if (_blocksActive) await loadBlockedUsers();
    }
    if (kind == FriendsChangeKind.requestReceived) {
      final request = refreshed?.incomingRequests
          .where((candidate) => candidate.id == requestId)
          .firstOrNull;
      if (request != null &&
          !toastNotifications.any((item) => item.id == request.id)) {
        toastNotifications = List.unmodifiable([
          ...toastNotifications,
          FriendsToastNotification(
            kind: FriendsToastKind.requestReceived,
            id: request.id,
            username: request.profile.username,
          ),
        ]);
        _notify();
      }
    }
    if (searchActive) await _rerunCurrentSearch();
  }

  Future<void> _runMutation(
    String kind,
    String id,
    Future<Object?> Function() operation,
  ) async {
    final key = '$kind:$id';
    if (_pendingMutations.contains(key)) return;
    _pendingMutations.add(key);
    mutationError = null;
    _notify();
    try {
      await operation();
      if (_blocksActive) await loadBlockedUsers();
      await refreshSnapshot();
      if (searchActive) await _rerunCurrentSearch();
    } on FriendsApiException catch (error) {
      mutationError = error.code;
      if (error.code == FriendsErrorCode.requestAlreadyReceived ||
          error.code == FriendsErrorCode.notFound) {
        await refreshSnapshot();
        if (searchActive) await _rerunCurrentSearch();
      }
    } catch (_) {
      mutationError = FriendsErrorCode.server;
    } finally {
      _pendingMutations.remove(key);
      _notify();
    }
  }

  Future<void> _rerunCurrentSearch({bool showLoading = false}) async {
    _searchTimer?.cancel();
    _searchTimer = null;
    final term = searchTerm.trim();
    if (!searchActive || term.length < 2) {
      searchLoading = false;
      _notify();
      return;
    }
    // A background refresh keeps the displayed results; there is nothing to
    // keep while loading or on error.
    await _performSearch(
      term,
      showLoading: showLoading || searchLoading || searchError,
    );
  }

  Future<void> _performSearch(String term, {bool showLoading = true}) async {
    final generation = _generation;
    final version = ++_searchVersion;
    if (showLoading) {
      searchLoading = true;
      searchError = false;
      _notify();
    }
    try {
      final results = await _api.search(term);
      if (generation == _generation &&
          version == _searchVersion &&
          searchActive &&
          searchTerm.trim() == term) {
        searchResults = results;
      }
    } catch (_) {
      if (showLoading &&
          generation == _generation &&
          version == _searchVersion) {
        searchError = true;
      }
    } finally {
      if (generation == _generation && version == _searchVersion) {
        searchLoading = false;
        _notify();
      }
    }
  }

  void _stop() {
    _generation++;
    _snapshotVersion++;
    _searchVersion++;
    for (final entry in _socketHandlers.entries) {
      _socket.off(entry.key, entry.value);
    }
    _socketHandlers.clear();
    _profileChanges.stop();
    _searchTimer?.cancel();
    _searchTimer = null;
    _activeUserId = null;
    _blocksVersion++;
    _blocksActive = false;
    blockedUsers = const [];
    blocksLoading = false;
    blocksError = false;
    snapshot = null;
    snapshotLoading = false;
    snapshotError = false;
    mutationError = null;
    changeNotice = null;
    changeNoticeUsername = null;
    toastNotifications = const [];
    searchTerm = '';
    searchResults = const [];
    searchLoading = false;
    searchError = false;
    searchActive = false;
    _pendingMutations.clear();
    _notify();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _auth.removeListener(_syncAccount);
    _stop();
    if (_ownsApi) {
      final api = _api;
      if (api is FriendsApi) api.dispose();
    }
    if (_ownsProfileChanges) _profileChanges.dispose();
    super.dispose();
  }
}
