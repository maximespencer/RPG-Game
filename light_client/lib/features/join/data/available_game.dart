class AvailableGame {
  const AvailableGame({
    required this.roomId,
    required this.mapId,
    required this.organizer,
    required this.boardSize,
    required this.playerCount,
    required this.maxPlayers,
    required this.avatarImages,
    this.playerNames = const [],
    required this.mode,
    this.hasStarted = false,
    this.isDropInDropOut = false,
    this.isFriendsOnly = false,
    this.entryFee = 0,
    this.mapImage,
    this.isFull = false,
  });

  factory AvailableGame.fromJson(Map<String, dynamic> json) {
    final hasStarted = json['hasStarted'] == true;
    final allPlayers = (json['players'] as List<dynamic>? ?? const [])
        .cast<Map<String, dynamic>>();
    // Those who left a started game stay listed (inactive) but hold no seat.
    final players = allPlayers
        .where((player) => !hasStarted || player['isActive'] != false)
        .toList();
    // The organizer is flagged: once a game starts, its players are listed in
    // turn order, so the first one is not the organizer anymore.
    final organizerPlayer =
        allPlayers
            .where((player) => player['isOrganizer'] == true)
            .firstOrNull ??
        players.firstOrNull;
    final organizer =
        (organizerPlayer?['character']
                as Map<String, dynamic>?)?['characterName']
            as String? ??
        '';
    // Each seated player's character avatar and name, in seat order.
    final seated = [
      for (final player in players)
        if (player['character'] case final Map<String, dynamic> character)
          if ((character['avatarSelected'] as Map<String, dynamic>?)?['avatar']
              case final String avatar)
            (
              avatar: _localAvatarPath(avatar),
              name: character['characterName'] as String? ?? '',
            ),
    ];

    return AvailableGame(
      roomId: json['roomId'] as String,
      mapId: json['mapId'] as String? ?? '',
      organizer: organizer,
      boardSize: int.parse(json['boardSize'].toString()),
      playerCount: players.length,
      maxPlayers: int.parse(json['maxPlayers'].toString()),
      avatarImages: [for (final player in seated) player.avatar],
      playerNames: [for (final player in seated) player.name],
      isFull: json['isFull'] == true,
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

  /// The seated players' names, in the same order as [avatarImages].
  final List<String> playerNames;
  final String mode;
  final bool hasStarted;
  final bool isDropInDropOut;
  final bool isFriendsOnly;

  /// Coins every player pays to enter, the organizer included; 0 when free.
  final int entryFee;

  /// The map's preview (a base64 data URL), null when the map had none
  /// (SRS 3.5.1.3).
  final String? mapImage;

  /// No seat left (SRS 3.5.1.5): still listed, but cannot be joined.
  final bool isFull;

  static String _localAvatarPath(String serverPath) {
    final fileName = serverPath.replaceAll('\\', '/').split('/').last;
    return 'assets/avatars/$fileName';
  }
}
