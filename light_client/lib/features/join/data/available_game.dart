class AvailableGame {
  const AvailableGame({
    required this.roomId,
    required this.mapId,
    required this.organizer,
    required this.boardSize,
    required this.playerCount,
    required this.maxPlayers,
    required this.avatarImages,
    required this.mode,
    this.hasStarted = false,
    this.isDropInDropOut = false,
    this.isFriendsOnly = false,
    this.entryFee = 0,
    this.mapImage,
  });

  factory AvailableGame.fromJson(Map<String, dynamic> json) {
    final hasStarted = json['hasStarted'] == true;
    // Those who left a started game stay listed (inactive) but hold no seat.
    final players = (json['players'] as List<dynamic>? ?? const [])
        .cast<Map<String, dynamic>>()
        .where((player) => !hasStarted || player['isActive'] != false)
        .toList();
    final organizer = players.isEmpty
        ? ''
        : ((players.first['character']
                      as Map<String, dynamic>?)?['characterName']
                  as String? ??
              '');
    final avatars = players
        .map(
          (player) =>
              ((player['character'] as Map<String, dynamic>?)?['avatarSelected']
                      as Map<String, dynamic>?)?['avatar']
                  as String?,
        )
        .whereType<String>()
        .map(_localAvatarPath)
        .toList();

    return AvailableGame(
      roomId: json['roomId'] as String,
      mapId: json['mapId'] as String? ?? '',
      organizer: organizer,
      boardSize: int.parse(json['boardSize'].toString()),
      playerCount: players.length,
      maxPlayers: int.parse(json['maxPlayers'].toString()),
      avatarImages: avatars,
      mode: json['gameMode'] as String? ?? '',
      hasStarted: hasStarted,
      isDropInDropOut: json['isDropInDropOut'] == true,
      isFriendsOnly: json['access'] == 'friendsOnly',
      entryFee: (json['entryFee'] as num?)?.toInt() ?? 0,
      mapImage: switch (json['mapImage']) {
        final String image when image.isNotEmpty => image,
        _ => null,
      },
    );
  }

  final String roomId;
  final String mapId;
  final String organizer;
  final int boardSize;
  final int playerCount;
  final int maxPlayers;
  final List<String> avatarImages;
  final String mode;
  final bool hasStarted;
  final bool isDropInDropOut;
  final bool isFriendsOnly;

  /// Coins every player pays to enter, the organizer included; 0 when free.
  final int entryFee;

  /// The map's preview (a base64 data URL), null when the map had none
  /// (SRS 3.5.1.3).
  final String? mapImage;

  static String _localAvatarPath(String serverPath) {
    final fileName = serverPath.replaceAll('\\', '/').split('/').last;
    return 'assets/avatars/$fileName';
  }
}
