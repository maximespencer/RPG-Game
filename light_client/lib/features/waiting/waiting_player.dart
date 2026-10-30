class WaitingPlayer {
  const WaitingPlayer({
    required this.playerId,
    required this.socketId,
    required this.name,
    required this.avatarPath,
    required this.isOrganizer,
    this.accountAvatar,
    this.accountNameColor,
  });

  factory WaitingPlayer.fromJson(Map<String, dynamic> json) {
    final character =
        (json['character'] as Map?)?.cast<String, dynamic>() ?? {};
    final avatar =
        (character['avatarSelected'] as Map?)?.cast<String, dynamic>() ?? {};
    final serverPath = avatar['avatar'] as String? ?? '';
    final fileName = serverPath.replaceAll('\\', '/').split('/').last;
    return WaitingPlayer(
      playerId: json['playerId'] as String? ?? '',
      socketId: json['socketId'] as String? ?? '',
      name: character['characterName'] as String? ?? '',
      avatarPath: 'assets/avatars/$fileName',
      isOrganizer: json['isOrganizer'] as bool? ?? false,
      accountAvatar: json['accountAvatar'] as String?,
      accountNameColor: json['accountNameColor'] as String?,
    );
  }

  final String playerId;
  final String socketId;
  final String name;

  /// The character's avatar.
  final String avatarPath;
  final bool isOrganizer;

  /// The account's avatar (3.4.1.4), set by the server for a human player;
  /// null for a virtual player, which has no account.
  final String? accountAvatar;

  /// The account's equipped username color (a name-color item id), null for
  /// the default color or a virtual player.
  final String? accountNameColor;
}
