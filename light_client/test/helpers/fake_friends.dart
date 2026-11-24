import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_application_1/features/friends/friend_profile_changes.dart';
import 'package:flutter_application_1/features/friends/friends_api.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';

const alice = FriendProfile(
  id: 'alice-id',
  username: 'Alice',
  avatar: 'assets/profile-avatars/profile1.webp',
  isOnline: true,
);

const bob = FriendProfile(
  id: 'bob-id',
  username: 'Bob',
  avatar: 'assets/profile-avatars/profile2.webp',
  isOnline: false,
);

final aliceRequest = FriendRequest(
  id: 'request-1',
  profile: alice,
  createdAt: DateTime.utc(2026, 10, 18),
);

class FakeFriendsApi implements FriendsRepository {
  List<FriendProfile> blockedUsers = [];
  int blockCalls = 0;
  int unblockCalls = 0;

  @override
  Future<List<FriendProfile>> getBlockedUsers() async => blockedUsers;

  @override
  Future<void> blockUser(String userId) async {
    if (mutationError case final Object error) throw error;
    blockCalls++;
    if (userId == alice.id && !blockedUsers.contains(alice)) {
      blockedUsers = [...blockedUsers, alice];
    }
    snapshot = FriendsSnapshot(
      friends: snapshot.friends.where((p) => p.id != userId).toList(),
      incomingRequests: snapshot.incomingRequests
          .where((p) => p.profile.id != userId)
          .toList(),
      outgoingRequests: snapshot.outgoingRequests
          .where((p) => p.profile.id != userId)
          .toList(),
    );
  }

  @override
  Future<void> unblockUser(String userId) async {
    if (mutationError case final Object error) throw error;
    unblockCalls++;
    blockedUsers = blockedUsers.where((p) => p.id != userId).toList();
  }

  FriendsSnapshot snapshot = FriendsSnapshot.empty;
  List<FriendSearchResult> searchResults = const [];
  Completer<List<FriendSearchResult>>? pendingSearch;
  Object? snapshotError;
  Object? mutationError;
  int snapshotCalls = 0;
  int searchCalls = 0;
  int sendCalls = 0;
  int acceptCalls = 0;
  int rejectCalls = 0;
  int cancelCalls = 0;
  String? lastCancelledRequest;
  int removeCalls = 0;
  String? lastSearch;

  @override
  Future<FriendsSnapshot> getSnapshot() async {
    snapshotCalls++;
    if (snapshotError case final Object error) throw error;
    return snapshot;
  }

  @override
  Future<List<FriendSearchResult>> search(String term) async {
    searchCalls++;
    lastSearch = term;
    if (pendingSearch case final pending?) return pending.future;
    return searchResults;
  }

  @override
  Future<FriendRequest> sendRequest(String targetUserId) async {
    sendCalls++;
    if (mutationError case final Object error) throw error;
    return FriendRequest(
      id: 'sent-request',
      profile: alice,
      createdAt: DateTime.utc(2026, 10, 18),
    );
  }

  @override
  Future<FriendProfile> acceptRequest(String requestId) async {
    acceptCalls++;
    if (mutationError case final Object error) throw error;
    return alice;
  }

  @override
  Future<void> rejectRequest(String requestId) async {
    rejectCalls++;
    if (mutationError case final Object error) throw error;
  }

  @override
  Future<void> cancelRequest(String requestId) async {
    cancelCalls++;
    lastCancelledRequest = requestId;
    if (mutationError case final Object error) throw error;
    snapshot = FriendsSnapshot(
      friends: snapshot.friends,
      incomingRequests: snapshot.incomingRequests,
      outgoingRequests: snapshot.outgoingRequests
          .where((request) => request.id != requestId)
          .toList(),
    );
  }

  @override
  Future<void> removeFriend(String friendId) async {
    removeCalls++;
    if (mutationError case final Object error) throw error;
  }
}

class FakeFriendProfileChanges implements FriendProfileChanges {
  VoidCallback? onChange;
  VoidCallback? onSubscribed;
  int startCalls = 0;
  int stopCalls = 0;

  @override
  void start({
    required VoidCallback onChange,
    required VoidCallback onSubscribed,
  }) {
    startCalls++;
    this.onChange = onChange;
    this.onSubscribed = onSubscribed;
  }

  @override
  void stop() {
    stopCalls++;
    onChange = null;
    onSubscribed = null;
  }

  @override
  void dispose() => stop();
}
