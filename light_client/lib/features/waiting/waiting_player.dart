class WaitingPlayer {
  const WaitingPlayer({
    required this.playerId,
    required this.socketId,
    required this.name,
    required this.avatarPath,
    required this.isOrganizer,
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
    );
  }

  final String playerId;
  final String socketId;
  final String name;
  final String avatarPath;
  final bool isOrganizer;
}
