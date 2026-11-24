enum PendingRelationship { none, incoming, outgoing }

enum FriendsChangeKind {
  requestReceived,
  requestAccepted,
  requestRejected,
  requestCancelled,
  friendRemoved,
  blockingChanged,
}

class FriendProfile {
  const FriendProfile({
    required this.id,
    required this.username,
    required this.avatar,
    required this.isOnline,
    this.customAvatarPath,
    this.nameColor,
  });

  final String id;
  final String username;
  final String avatar;
  final String? customAvatarPath;
  final bool isOnline;

  /// The equipped username color: a name-color item id, null for the default.
  final String? nameColor;

  factory FriendProfile.fromJson(Map<String, dynamic> json) {
    if (json case {
      'id': final String id,
      'username': final String username,
      'avatar': final String avatar,
      'isOnline': final bool isOnline,
    }) {
      return FriendProfile(
        id: id,
        username: username,
        avatar: avatar,
        customAvatarPath: json['customAvatarPath'] as String?,
        isOnline: isOnline,
        nameColor: json['nameColor'] as String?,
      );
    }
    throw const FormatException('Invalid friend profile');
  }
}

class FriendRequest {
  const FriendRequest({
    required this.id,
    required this.profile,
    required this.createdAt,
  });

  final String id;
  final FriendProfile profile;
  final DateTime createdAt;

  factory FriendRequest.fromJson(Map<String, dynamic> json) {
    if (json case {
      'id': final String id,
      'profile': final Map<String, dynamic> profile,
      'createdAt': final String createdAt,
    }) {
      return FriendRequest(
        id: id,
        profile: FriendProfile.fromJson(profile),
        createdAt: DateTime.parse(createdAt),
      );
    }
    throw const FormatException('Invalid friend request');
  }
}

class FriendsSnapshot {
  const FriendsSnapshot({
    required this.friends,
    required this.incomingRequests,
    required this.outgoingRequests,
  });

  static const empty = FriendsSnapshot(
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  );

  final List<FriendProfile> friends;
  final List<FriendRequest> incomingRequests;
  final List<FriendRequest> outgoingRequests;

  factory FriendsSnapshot.fromJson(
    Map<String, dynamic> json,
  ) => FriendsSnapshot(
    friends: _list(json['friends'], FriendProfile.fromJson),
    incomingRequests: _list(json['incomingRequests'], FriendRequest.fromJson),
    outgoingRequests: _list(json['outgoingRequests'], FriendRequest.fromJson),
  );
}

class FriendSearchResult extends FriendProfile {
  const FriendSearchResult({
    required super.id,
    required super.username,
    required super.avatar,
    required super.isOnline,
    required this.pendingRelationship,
    this.isFriend = false,
    this.isBlocked = false,
    super.customAvatarPath,
    super.nameColor,
    this.requestId,
  });

  final bool isFriend;
  final bool isBlocked;
  final PendingRelationship pendingRelationship;
  final String? requestId;

  factory FriendSearchResult.fromJson(Map<String, dynamic> json) {
    final profile = FriendProfile.fromJson(json);
    final relationship = switch (json['pendingRelationship']) {
      'incoming' => PendingRelationship.incoming,
      'outgoing' => PendingRelationship.outgoing,
      'none' => PendingRelationship.none,
      _ => throw const FormatException('Invalid pending relationship'),
    };
    return FriendSearchResult(
      id: profile.id,
      username: profile.username,
      avatar: profile.avatar,
      customAvatarPath: profile.customAvatarPath,
      nameColor: profile.nameColor,
      isOnline: profile.isOnline,
      isFriend: json['isFriend'] == true,
      isBlocked: json['isBlocked'] == true,
      pendingRelationship: relationship,
      requestId: json['requestId'] as String?,
    );
  }
}

enum FriendsToastKind { requestReceived, friendOnline }

class FriendsToastNotification {
  const FriendsToastNotification({
    required this.kind,
    required this.id,
    required this.username,
  });

  final FriendsToastKind kind;
  final String id;
  final String username;
}

List<T> _list<T>(dynamic value, T Function(Map<String, dynamic>) parse) {
  if (value is! List<dynamic>) throw const FormatException('Invalid list');
  return List.unmodifiable(
    value.map((item) => parse((item as Map).cast<String, dynamic>())),
  );
}
