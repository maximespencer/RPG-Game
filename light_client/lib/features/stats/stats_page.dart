import 'dart:async';

import 'package:flutter/foundation.dart' show mergeSort;
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/widgets/account_badge.dart';
import '../../shared/widgets/space_background.dart';
import '../account/account_page.dart';
import '../chat/active_room.dart';
import '../boutique/name_effect_text.dart';
import '../home/home_page.dart';
import '../wallet/wallet_api.dart';
import '../wallet/wallet_balance.dart';
import '../wallet/wallet_scope.dart';

const _pink = Color(0xFFEC258D);
const _purple = Color(0xFF7900BF);
const _blue = Color(0xFF4867E8);
const _cyan = Color(0xFF42E8B4);
const _statsPanelBackground = Color(0x99141428);
const _statsPanelBorder = Color(0x66636463);
const _rowColor = Color(0x4D1E1E32);
// The team colors of the game screen and the heavy client's player cards.
const _teamAColor = Color(0xFFFF4D4D);
const _teamBColor = Color(0xFF3DDC5C);
// common/enums/team.enum.ts.
const _teamAWire = 'équipe rouge';
const _teamBWire = 'équipe verte';
const _alternateRow = Color(0x4D28283C);

final BoxDecoration _statsPanelDecoration = BoxDecoration(
  color: _statsPanelBackground,
  border: Border.all(color: _statsPanelBorder, width: 2),
  borderRadius: BorderRadius.circular(9),
  boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 10)],
);

class StatsPage extends StatefulWidget {
  const StatsPage({
    required this.roomId,
    this.playerName = '',
    this.appSocket,
    super.key,
  });

  final String roomId;
  final String playerName;
  final AppSocket? appSocket;

  @override
  State<StatsPage> createState() => _StatsPageState();
}

class _StatsPageState extends State<StatsPage> {
  late final _socket = widget.appSocket ?? AppSocket.instance;
  Map<String, dynamic>? _stats;
  String? _error;
  late final void Function(dynamic) _handler;

  @override
  void initState() {
    super.initState();
    ActiveRoom.instance.current.value = ActiveRoomInfo(
      roomId: widget.roomId,
      playerName: widget.playerName,
    );
    _handler = (payload) {
      if (!mounted) return;
      final envelope = _map(payload);
      setState(() {
        _stats = _map(envelope['gameStats']);
        _error = _stats!.isEmpty
            ? AppLocalizations.of(context).statsUnavailable
            : null;
      });
    };
    _socket.on(SocketEvents.sendStats, _handler);
    unawaited(_requestStats());
  }

  Future<void> _requestStats() async {
    try {
      await _socket.connect();
      _socket.emit(SocketEvents.sendStats, widget.roomId);
    } catch (_) {
      if (mounted) {
        setState(() => _error = AppLocalizations.of(context).statsLoadError);
      }
    }
  }

  @override
  void dispose() {
    _socket.off(SocketEvents.sendStats, _handler);
    if (_socket.connected) {
      _socket.emit(SocketEvents.leaveGameChatChannel, widget.roomId);
    }
    final activeRoom = ActiveRoom.instance.current.value;
    if (activeRoom?.roomId == widget.roomId) {
      ActiveRoom.instance.current.value = null;
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppPalette.of(context).background,
    body: SpaceBackground(
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(7),
          child: Column(
            children: [
              _header(),
              const SizedBox(height: 8),
              Expanded(child: _body()),
            ],
          ),
        ),
      ),
    ),
  );

  Widget _header() => Container(
    height: 62,
    width: double.infinity,
    decoration: _pageHeaderDecoration(),
    child: Stack(
      alignment: Alignment.center,
      children: [
        Positioned.fill(
          left: 270,
          right: 270,
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              AppLocalizations.of(context).statsTitle,
              style: _pixel(context, 24),
              maxLines: 1,
            ),
          ),
        ),
        Positioned(
          right: 10,
          child: AccountBadge(
            keyPrefix: 'stats',
            onOpenProfile: () => _openAccount(AccountTab.profile),
            onOpenSettings: () => _openAccount(AccountTab.preferences),
          ),
        ),
      ],
    ),
  );

  Widget _body() => _stats == null ? _loadingState() : _statsContent(_stats!);

  Widget _loadingState() => Center(
    child: _error == null
        ? const CircularProgressIndicator(color: _purple)
        : Text(_error!, style: _pixel(context, 18)),
  );

  Widget _statsContent(Map<String, dynamic> stats) {
    final data = _StatsViewData.from(
      stats,
      playerFallback: AppLocalizations.of(context).gamePlayerFallback,
      teamALabel: AppLocalizations.of(context).statsTeamA,
      teamBLabel: AppLocalizations.of(context).statsTeamB,
    );
    return Column(
      children: [
        Expanded(
          flex: 2,
          child: _framedPanel(_horizontalTable(700, _gameTable(data))),
        ),
        const SizedBox(height: 10),
        Expanded(
          flex: 4,
          child: _framedPanel(_horizontalTable(700, _playersTable(data))),
        ),
        SizedBox(
          height: 76,
          child: Center(
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (_reward() case final reward?) ...[
                  _rewardBanner(reward),
                  const SizedBox(width: 16),
                ],
                SizedBox(
                  width: 250,
                  height: 48,
                  child: ElevatedButton(
                    onPressed: _goHome,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppPalette.of(context).isOrbital
                          ? AppPalette.of(context).action
                          : _purple,
                      foregroundColor: Colors.white,
                      shape: const RoundedRectangleBorder(),
                      side: const BorderSide(color: Colors.black, width: 3),
                      textStyle: _pixel(context, 17, color: Colors.white),
                    ),
                    child: Text(AppLocalizations.of(context).statsReturnHome),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  // The coins this game paid, sent by the server as the game ended.
  GameReward? _reward() =>
      WalletScope.maybeOf(context)?.rewardFor(widget.roomId);

  Widget _rewardBanner(GameReward reward) => Flexible(
    child: Container(
      key: const ValueKey('stats-reward'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      decoration: BoxDecoration(
        color: AppPalette.of(context).panelFill(0.8),
        border: Border.all(color: _blue, width: 2),
        borderRadius: BorderRadius.circular(28),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.toll, color: Color(0xFFFFD60A)),
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              rewardMessage(AppLocalizations.of(context), reward),
              style: TextStyle(
                color: AppPalette.of(context).onBackground,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _horizontalTable(double minWidth, Widget child) => LayoutBuilder(
    builder: (context, constraints) => SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: SizedBox(
        width: constraints.maxWidth.clamp(minWidth, 2000).toDouble(),
        child: child,
      ),
    ),
  );

  Widget _gameTable(_StatsViewData data) {
    final l10n = AppLocalizations.of(context);
    return _StatsTable(
      headerGradient: const LinearGradient(colors: [_pink, _blue]),
      columns: [
        l10n.statsGameDuration,
        l10n.statsTurnCount,
        l10n.statsTeleportationCount,
        l10n.statsTilesVisitedAtLeastOnce,
        l10n.statsDoorsUsed,
        l10n.statsFlagHolderCount,
      ],
      flexes: const [10, 11, 18, 18, 15, 17],
      rows: [data.gameValues],
    );
  }

  Widget _playersTable(_StatsViewData data) {
    final l10n = AppLocalizations.of(context);
    return _StatsTable(
      headerGradient: const LinearGradient(colors: [_purple, _cyan]),
      columns: [
        l10n.statsPlayer,
        // CTF only: who played together.
        if (data.isCtf) l10n.statsTeam,
        l10n.statsCombatCount,
        l10n.statsVictoryCount,
        l10n.statsDefeatCount,
        l10n.statsDrawCount,
        l10n.statsTotalLivesLost,
        l10n.statsTotalLivesTaken,
        l10n.statsTilesVisited,
        // CTF only (SRS 3.5.5.13).
        if (data.isCtf) l10n.statsFlagPickups,
      ],
      flexes: [
        27,
        if (data.isCtf) 14,
        13,
        13,
        13,
        13,
        13,
        13,
        18,
        if (data.isCtf) 14,
      ],
      rows: data.playerRows,
      avatars: data.avatars,
      nameColorIds: data.nameColorIds,
      teamColors: data.teamColors,
    );
  }

  Widget _framedPanel(Widget child) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(8),
    decoration: AppPalette.of(context).isOrbital
        ? BoxDecoration(
            color: AppPalette.of(context).panelFill(),
            border: Border.all(color: AppPalette.of(context).outline, width: 2),
            borderRadius: BorderRadius.circular(9),
            boxShadow: [
              BoxShadow(
                color: AppPalette.of(context).shadow,
                offset: const Offset(4, 5),
              ),
            ],
          )
        : _statsPanelDecoration,
    child: SingleChildScrollView(child: child),
  );

  BoxDecoration _pageHeaderDecoration() {
    final light = Theme.of(context).brightness == Brightness.light;
    return BoxDecoration(
      color: light ? AppPalette.of(context).surface : const Color(0x99141428),
      border: Border.all(
        color: light ? AppPalette.of(context).outline : const Color(0x66636463),
        width: 2,
      ),
      borderRadius: BorderRadius.circular(9),
      boxShadow: const [BoxShadow(color: Colors.black54, blurRadius: 10)],
    );
  }

  void _goHome() => Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute<void>(builder: (_) => const HomePage()),
    (_) => false,
  );

  // The game is over: Back from the account page leads home, like the heavy
  // client, not back to these stats.
  Future<void> _openAccount(AccountTab tab) async {
    final navigator = Navigator.of(context);
    _goHome();
    await navigator.push(
      MaterialPageRoute<void>(builder: (_) => AccountPage(initialTab: tab)),
    );
  }
}

class _StatsTable extends StatelessWidget {
  const _StatsTable({
    required this.headerGradient,
    required this.columns,
    required this.flexes,
    required this.rows,
    this.avatars = const [],
    this.nameColorIds = const [],
    this.teamColors = const [],
  });

  final Gradient headerGradient;
  final List<String> columns;
  final List<int> flexes;
  final List<List<String>> rows;
  final List<String?> avatars;

  /// Each player's equipped name-color item, for the first column.
  final List<String?> nameColorIds;

  /// Each player's team color, for the second column (CTF only).
  final List<Color?> teamColors;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(13),
      child: Column(
        children: [
          Container(
            height: 54,
            decoration: BoxDecoration(
              gradient: AppPalette.of(context).isOrbital
                  ? LinearGradient(
                      colors: [
                        AppPalette.of(context).action,
                        AppPalette.of(context).actionStrong,
                      ],
                    )
                  : headerGradient,
            ),
            child: _tableRow(context, columns, header: true),
          ),
          ...rows.indexed.map(
            (entry) => Container(
              height: 76,
              color: AppPalette.of(context).isOrbital
                  ? (entry.$1.isEven
                        ? AppPalette.of(context).surface
                        : AppPalette.of(context).surfaceBright)
                  : (entry.$1.isEven ? _rowColor : _alternateRow),
              child: _tableRow(
                context,
                entry.$2,
                avatar: entry.$1 < avatars.length ? avatars[entry.$1] : null,
                nameColorId: entry.$1 < nameColorIds.length
                    ? nameColorIds[entry.$1]
                    : null,
                teamColor: entry.$1 < teamColors.length
                    ? teamColors[entry.$1]
                    : null,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _tableRow(
    BuildContext context,
    List<String> values, {
    bool header = false,
    String? avatar,
    String? nameColorId,
    Color? teamColor,
  }) => Row(
    children: List.generate(values.length, (index) {
      final content = index == 0 && avatar != null && !header
          ? Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: NameEffectText(
                    values[index],
                    itemId: nameColorId,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 10),
                _avatar(context, avatar),
              ],
            )
          : index == 1 && teamColor != null && !header
          ? Text(
              values[index],
              textAlign: TextAlign.center,
              style: TextStyle(color: teamColor, fontWeight: FontWeight.bold),
            )
          : Text(values[index], textAlign: TextAlign.center);
      return Expanded(
        flex: flexes[index],
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 3),
          child: DefaultTextStyle(
            style: header
                ? _pixel(context, 11, color: Colors.white)
                : GoogleFonts.roboto(
                    color: AppPalette.of(context).isOrbital
                        ? AppPalette.of(context).onBackground
                        : Colors.white,
                    fontSize: 13,
                  ),
            textAlign: TextAlign.center,
            child: Center(child: content),
          ),
        ),
      );
    }),
  );

  Widget _avatar(BuildContext context, String source) => Image(
    image: source.startsWith('http')
        ? NetworkImage(source)
        : AssetImage(source),
    width: 40,
    height: 50,
    fit: BoxFit.contain,
    errorBuilder: (_, _, _) =>
        const Icon(Icons.person, color: Colors.white, size: 28),
  );
}

class _StatsViewData {
  const _StatsViewData({
    required this.gameValues,
    required this.playerRows,
    required this.avatars,
    required this.nameColorIds,
    required this.teamColors,
    required this.isCtf,
  });

  factory _StatsViewData.from(
    Map<String, dynamic> stats, {
    required String playerFallback,
    required String teamALabel,
    required String teamBLabel,
  }) {
    final board = _map(stats['board']);
    final tiles = board['tiles'] is List ? board['tiles'] as List : const [];
    final players = stats['playersStats'] is List
        ? [...stats['playersStats'] as List]
        : [];
    final start = DateTime.tryParse('${stats['startTime']}');
    final end = DateTime.tryParse('${stats['endTime']}');
    final duration = start != null && end != null
        ? end.difference(start)
        : null;
    // Only a CTF game tracks its flag holders.
    final isCtf = stats['flagHolders'] is List;
    final totalDoors = tiles.where((tile) {
      final type = _map(tile)['type'];
      return type == 'ClosedDoor' || type == 'OpenedDoor';
    }).length;
    Map<String, dynamic> statOf(dynamic entry) {
      final pair = entry is List ? entry : const [];
      return pair.length > 1 ? _map(pair[1]) : <String, dynamic>{};
    }

    // In CTF, teammates are listed together (team A first); those who left
    // stay at the bottom, as the server sent them.
    if (isCtf) {
      int rank(dynamic entry) {
        final stat = statOf(entry);
        return (stat['hasLeft'] == true ? 2 : 0) +
            (stat['team'] == _teamBWire ? 1 : 0);
      }

      mergeSort(players, compare: (a, b) => rank(a) - rank(b));
    }
    final rows = <List<String>>[];
    final avatars = <String?>[];
    final nameColorIds = <String?>[];
    final teamColors = <Color?>[];
    for (final entry in players) {
      final stat = statOf(entry);
      final player = _map(stat['player']);
      final team = stat['team'];
      rows.add([
        '${player['characterName'] ?? playerFallback}',
        if (isCtf)
          team == _teamAWire
              ? teamALabel
              : team == _teamBWire
              ? teamBLabel
              : '',
        '${_number(stat['nCombats'])}',
        '${_number(stat['nVictories'])}',
        '${_number(stat['nCombats']) - _number(stat['nVictories']) - _number(stat['nDraws'])}',
        '${_number(stat['nDraws'])}',
        '${_number(stat['nTotalLostHP'])}',
        '${_number(stat['nTotalTakenHP'])}',
        _percent(_listLength(stat['visitedTiles']), tiles.length),
        if (isCtf) '${_number(stat['nFlagPickups'])}',
      ]);
      avatars.add(_lightAvatarPath(_map(player['avatarSelected'])['avatar']));
      nameColorIds.add(stat['nameColor'] as String?);
      teamColors.add(
        team == _teamAWire
            ? _teamAColor
            : team == _teamBWire
            ? _teamBColor
            : null,
      );
    }
    return _StatsViewData(
      gameValues: [
        duration == null ? 'N/A' : _formatDuration(duration),
        '${_number(stats['nTurns'])}',
        _optionalCount(stats['nTeleportations']),
        _percent(_listLength(stats['visitedTiles']), tiles.length),
        _percent(_listLength(stats['usedDoors']), totalDoors),
        _optionalListCount(stats['flagHolders']),
      ],
      playerRows: rows,
      avatars: avatars,
      nameColorIds: nameColorIds,
      teamColors: teamColors,
      isCtf: isCtf,
    );
  }

  final List<String> gameValues;
  final List<List<String>> playerRows;
  final List<String?> avatars;
  final List<String?> nameColorIds;
  final List<Color?> teamColors;
  final bool isCtf;
}

int _number(dynamic value) => value is num ? value.toInt() : 0;
int _listLength(dynamic value) => value is List ? value.length : 0;
// N/A only when the stat does not apply (no teleportation tile): 0 is a count.
String _optionalCount(dynamic value) =>
    value == null ? 'N/A' : '${_number(value)}';
String _optionalListCount(dynamic value) =>
    value is List ? '${value.length}' : 'N/A';
String _percent(int amount, int total) =>
    total == 0 ? 'N/A' : '${(amount / total * 100).toStringAsFixed(1)}%';
String _formatDuration(Duration duration) =>
    '${duration.inMinutes.toString().padLeft(2, '0')}:${(duration.inSeconds % 60).toString().padLeft(2, '0')}';

String? _lightAvatarPath(dynamic value) {
  final source = value?.toString();
  if (source == null || source.isEmpty) return null;
  return source.replaceFirst('assets/images/', 'assets/avatars/');
}

Map<String, dynamic> _map(dynamic value) => value is Map
    ? value.map((key, item) => MapEntry(key.toString(), item))
    : <String, dynamic>{};

TextStyle _pixel(BuildContext context, double size, {Color? color}) =>
    GoogleFonts.pixelifySans(
      color: color ?? AppPalette.of(context).onBackground,
      fontSize: size,
      fontWeight: FontWeight.bold,
    );
