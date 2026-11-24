import 'dart:async';

import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/friends/friends_api.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';
import 'package:flutter_application_1/features/friends/friends_state.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_friends.dart';

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeFriendsApi api;
  late FakeAppSocket socket;
  late FakeFriendProfileChanges profileChanges;
  late FriendsState state;

  setUp(() {
    authService = FakeAuthService();
    auth = AuthState(service: authService);
    api = FakeFriendsApi();
    socket = FakeAppSocket();
    profileChanges = FakeFriendProfileChanges();
    state = FriendsState(
      auth: auth,
      api: api,
      socket: socket,
      profileChanges: profileChanges,
    );
  });

  tearDown(() async {
    state.dispose();
    auth.dispose();
    await authService.events.close();
  });

  Future<void> login() async {
    await auth.login(identifier: 'testName', password: 'password');
    await Future<void>.delayed(Duration.zero);
  }

  test(
    'loads once per authenticated lifecycle and clears private state on logout',
    () async {
      api.snapshot = FriendsSnapshot(
        friends: const [],
        incomingRequests: [aliceRequest],
        outgoingRequests: const [],
      );

      await login();

      expect(api.snapshotCalls, 1);
      expect(state.pendingIncomingCount, 1);
      expect(socket.handlers[SocketEvents.friendsChanged], isNotEmpty);

      await auth.logout();

      expect(state.snapshot, isNull);
      expect(state.toastNotifications, isEmpty);
      expect(socket.handlers[SocketEvents.friendsChanged], isEmpty);
    },
  );

  test(
    'refreshes a live request, resolves its sender and queues one toast',
    () async {
      await login();
      api.snapshot = FriendsSnapshot(
        friends: const [],
        incomingRequests: [aliceRequest],
        outgoingRequests: const [],
      );

      socket.receive(SocketEvents.friendsChanged, {
        'kind': 'requestReceived',
        'requestId': aliceRequest.id,
      });
      await Future<void>.delayed(Duration.zero);
      socket.receive(SocketEvents.friendsChanged, {
        'kind': 'requestReceived',
        'requestId': aliceRequest.id,
      });
      await Future<void>.delayed(Duration.zero);

      expect(state.pendingIncomingCount, 1);
      expect(state.toastNotifications, hasLength(1));
      expect(state.toastNotifications.single.username, 'Alice');
      expect(
        state.toastNotifications.single.kind,
        FriendsToastKind.requestReceived,
      );
      expect(state.changeNotice, FriendsChangeKind.requestReceived);
    },
  );

  test('refreshes after reconnection without replaying a toast', () async {
    await login();
    final initialCalls = api.snapshotCalls;

    socket.receive('connect');
    socket.receive('connect');
    await Future<void>.delayed(Duration.zero);

    expect(api.snapshotCalls, initialCalls + 1);
    expect(state.toastNotifications, isEmpty);
  });

  test('keeps the rejecting username in the change notice', () async {
    api.snapshot = FriendsSnapshot(
      friends: const [],
      incomingRequests: const [],
      outgoingRequests: [aliceRequest],
    );
    await login();
    api.snapshot = FriendsSnapshot.empty;

    socket.receive(SocketEvents.friendsChanged, {
      'kind': 'requestRejected',
      'requestId': aliceRequest.id,
    });
    await Future<void>.delayed(Duration.zero);

    expect(state.changeNotice, FriendsChangeKind.requestRejected);
    expect(state.changeNoticeUsername, 'Alice');
  });

  test('refreshes an offline friend when their presence changes', () async {
    api.snapshot = const FriendsSnapshot(
      friends: [bob],
      incomingRequests: [],
      outgoingRequests: [],
    );
    await login();
    expect(state.snapshot!.friends.single.isOnline, isFalse);

    api.snapshot = const FriendsSnapshot(
      friends: [
        FriendProfile(
          id: 'bob-id',
          username: 'Bob',
          avatar: 'assets/profile-avatars/profile2.webp',
          isOnline: true,
        ),
      ],
      incomingRequests: [],
      outgoingRequests: [],
    );
    socket.receive(SocketEvents.friendsChanged, {'kind': 'presenceChanged'});
    await Future<void>.delayed(Duration.zero);

    expect(state.snapshot!.friends.single.isOnline, isTrue);
    expect(state.changeNotice, isNull);
    expect(state.toastNotifications.single.username, 'Bob');
    expect(state.toastNotifications.single.kind, FriendsToastKind.friendOnline);
  });

  test('debounces search and reruns it after a profile invalidation', () async {
    await login();
    state.activateSearch();
    state.setSearchTerm('al');
    state.setSearchTerm('alice');

    await Future<void>.delayed(friendSearchDebounce);
    await Future<void>.delayed(Duration.zero);

    expect(api.searchCalls, 1);
    expect(api.lastSearch, 'alice');

    profileChanges.onChange!();
    await Future<void>.delayed(Duration.zero);
    expect(api.searchCalls, 2);
  });

  group('background search refresh', () {
    const result = FriendSearchResult(
      id: 'max-id',
      username: 'Max',
      avatar: 'assets/profile-avatars/profile1.webp',
      isOnline: true,
      pendingRelationship: PendingRelationship.none,
    );
    late Completer<List<FriendSearchResult>> refresh;

    Future<void> showResults() async {
      await login();
      api.searchResults = const [result];
      state.setSearchTerm('max');
      state.activateSearch();
      await Future<void>.delayed(Duration.zero);
      refresh = api.pendingSearch = Completer();
    }

    test('keeps the results visible while it runs, then updates them', () async {
      await showResults();
      profileChanges.onChange!();

      expect(state.searchLoading, isFalse);
      expect(state.searchResults, const [result]);

      refresh.complete(const []);
      await Future<void>.delayed(Duration.zero);
      expect(state.searchResults, isEmpty);
    });

    test('keeps the results visible when it fails', () async {
      await showResults();
      profileChanges.onChange!();
      refresh.completeError(Exception('offline'));
      await Future<void>.delayed(Duration.zero);

      expect(state.searchError, isFalse);
      expect(state.searchResults, const [result]);
    });

    test('still reports an error when it replaces a search the user is waiting for', () async {
      await showResults();
      state.setSearchTerm('maxi');
      profileChanges.onChange!();
      expect(state.searchLoading, isTrue);

      refresh.completeError(Exception('offline'));
      await Future<void>.delayed(Duration.zero);

      expect(state.searchLoading, isFalse);
      expect(state.searchError, isTrue);
    });
  });

  test('subscribes to profile changes as soon as the user logs in', () async {
    await login();
    expect(profileChanges.startCalls, 1);
  });

  test('refreshes the snapshot when a friend\'s profile changes, even with no active search', () async {
    await login();
    final callsBeforeChange = api.snapshotCalls;

    profileChanges.onChange!();
    await Future<void>.delayed(Duration.zero);

    expect(api.snapshotCalls, callsBeforeChange + 1);
  });

  test(
    'cancels outgoing requests and reconciles stale cancellations',
    () async {
      api.snapshot = FriendsSnapshot(
        friends: const [],
        incomingRequests: const [],
        outgoingRequests: [aliceRequest],
      );
      await login();
      await state.cancelRequest(aliceRequest.id);
      expect(api.cancelCalls, 1);
      expect(api.lastCancelledRequest, aliceRequest.id);
      expect(state.snapshot!.outgoingRequests, isEmpty);
      expect(state.isMutationPending('cancel', aliceRequest.id), isFalse);
      final calls = api.snapshotCalls;
      api.mutationError = const FriendsApiException(FriendsErrorCode.notFound);
      await state.cancelRequest(aliceRequest.id);
      expect(state.mutationError, FriendsErrorCode.notFound);
      expect(api.snapshotCalls, calls + 1);
    },
  );

  test(
    'refreshes incoming requests and badge after sender cancellation',
    () async {
      api.snapshot = FriendsSnapshot(
        friends: const [],
        incomingRequests: [aliceRequest],
        outgoingRequests: const [],
      );
      await login();
      expect(state.pendingIncomingCount, 1);
      api.snapshot = FriendsSnapshot.empty;
      socket.receive(SocketEvents.friendsChanged, {
        'kind': 'requestCancelled',
        'requestId': aliceRequest.id,
      });
      await Future<void>.delayed(Duration.zero);
      expect(state.pendingIncomingCount, 0);
      expect(state.changeNotice, FriendsChangeKind.requestCancelled);
      expect(state.toastNotifications, isEmpty);
    },
  );

  test('stops watching profile changes on logout', () async {
    await login();
    await auth.logout();
    expect(profileChanges.stopCalls, greaterThanOrEqualTo(1));
  });

  test(
    'preserves reverse-request feedback and refreshes the snapshot',
    () async {
      await login();
      api.mutationError = const FriendsApiException(
        FriendsErrorCode.requestAlreadyReceived,
      );
      final callsBeforeMutation = api.snapshotCalls;

      await state.sendRequest('alice-id');

      expect(state.mutationError, FriendsErrorCode.requestAlreadyReceived);
      expect(api.snapshotCalls, callsBeforeMutation + 1);
      expect(state.isMutationPending('send', 'alice-id'), isFalse);
    },
  );
  test(
    'blocking clears relationships and unblocking never restores them',
    () async {
      api.snapshot = FriendsSnapshot(
        friends: const [alice],
        incomingRequests: [aliceRequest],
        outgoingRequests: const [],
      );
      await login();
      await state.loadBlockedUsers();
      await state.blockUser(alice.id);
      expect(state.snapshot!.friends, isEmpty);
      expect(state.snapshot!.incomingRequests, isEmpty);
      expect(state.blockedUsers.single.id, alice.id);
      await state.unblockUser(alice.id);
      expect(state.blockedUsers, isEmpty);
      expect(state.snapshot!.friends, isEmpty);
      expect(api.sendCalls, 0);
    },
  );

  test('blocking invalidation refreshes an active blocked list and clears stale toasts', () async {
    await login();
    await state.loadBlockedUsers();
    api.blockedUsers = const [alice];
    socket.receive(SocketEvents.friendsChanged, {'kind': 'blockingChanged'});
    await Future<void>.delayed(Duration.zero);
    expect(state.blockedUsers.single.id, alice.id);
  });
  test(
    'silently refreshes when another account blocks or unblocks this user',
    () async {
      await login();
      final previousCalls = api.snapshotCalls;
      socket.receive(SocketEvents.friendsChanged, {
        'kind': 'blockingChanged',
        'silent': true,
      });
      await Future<void>.delayed(Duration.zero);
      expect(api.snapshotCalls, previousCalls + 1);
      expect(state.changeNotice, isNull);
    },
  );

  test(
    'keeps the blocking notice for the account performing the action',
    () async {
      await login();
      socket.receive(SocketEvents.friendsChanged, {
        'kind': 'blockingChanged',
        'silent': false,
      });
      await Future<void>.delayed(Duration.zero);
      expect(state.changeNotice, FriendsChangeKind.blockingChanged);
    },
  );
}
