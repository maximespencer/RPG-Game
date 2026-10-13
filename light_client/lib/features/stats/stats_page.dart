import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../auth/auth_scope.dart';
import '../auth/registration_rules.dart';
import '../chat/chat_panel.dart';
import '../home/home_page.dart';
import '../settings/settings_page.dart';

const _background = Color(0xFF070713);
const _panel = Color(0xD9141428);
const _border = Color(0xFF3E3E52);
const _rowColor = Color(0x9A1E1E32);
const _alternateRow = Color(0x9A28283C);
const _pink = Color(0xFFEC258D);
const _purple = Color(0xFF7900BF);
const _blue = Color(0xFF4867E8);
const _cyan = Color(0xFF42E8B4);

class StatsPage extends StatefulWidget {
  const StatsPage({required this.roomId, this.playerName = '', super.key});

  final String roomId;
  final String playerName;

  @override
  State<StatsPage> createState() => _StatsPageState();
}

class _StatsPageState extends State<StatsPage> {
  final _socket = AppSocket.instance;
  Map<String, dynamic>? _stats;
  String? _error;
  late final void Function(dynamic) _handler;

  @override
  void initState() {
    super.initState();
    _handler = (payload) {
      if (!mounted) return;
      final envelope = _map(payload);
      setState(() {
        _stats = _map(envelope['gameStats']);
        _error = _stats!.isEmpty ? 'Statistiques indisponibles.' : null;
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
        setState(() => _error = 'Impossible de charger les statistiques.');
      }
    }
  }

  @override
  void dispose() {
    _socket.off(SocketEvents.sendStats, _handler);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: _background,
    body: DecoratedBox(
      decoration: const BoxDecoration(
        color: _background,
        image: DecorationImage(
          image: AssetImage('assets/background-images/space-background.gif'),
          fit: BoxFit.cover,
          opacity: .24,
        ),
      ),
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
    decoration: _panelDecoration(),
    child: Stack(
      alignment: Alignment.center,
      children: [
        Positioned.fill(
          left: 270,
          right: 270,
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: Text(
              'STATISTIQUES DE LA PARTIE',
              style: _pixel(24),
              maxLines: 1,
            ),
          ),
        ),
        Positioned(right: 10, child: _accountBadge()),
      ],
    ),
  );

  Widget _accountBadge() {
    final auth = AuthScope.of(context);
    final profile = auth.user;
    final predefinedIndex = profile == null
        ? -1
        : RegistrationRules.avatars.indexOf(profile.avatar);
    final ImageProvider? avatar = profile?.customAvatarUrl != null
        ? NetworkImage(profile!.customAvatarUrl!)
        : predefinedIndex < 0
        ? null
        : AssetImage('assets/avatars/avatar${predefinedIndex + 1}.webp');

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 36,
          height: 36,
          padding: const EdgeInsets.all(2),
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: const Color(0xFF101027),
            border: Border.all(color: _blue, width: 1.5),
          ),
          child: ClipOval(
            child: avatar == null
                ? const Icon(Icons.person, color: Colors.white, size: 22)
                : Image(
                    image: avatar,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const Icon(Icons.person, color: Colors.white, size: 22),
                  ),
          ),
        ),
        const SizedBox(width: 7),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 105),
          child: Text(
            profile?.username ?? '',
            overflow: TextOverflow.ellipsis,
            maxLines: 1,
            style: GoogleFonts.roboto(color: Colors.white, fontSize: 13),
          ),
        ),
        IconButton(
          key: const ValueKey('stats-settings-button'),
          tooltip: 'Paramètres',
          visualDensity: VisualDensity.compact,
          onPressed: () => Navigator.of(
            context,
          ).push(MaterialPageRoute<void>(builder: (_) => const SettingsPage())),
          icon: const Icon(Icons.settings, color: Colors.white, size: 22),
        ),
        IconButton(
          key: const ValueKey('stats-logout-button'),
          tooltip: 'Se déconnecter',
          visualDensity: VisualDensity.compact,
          onPressed: auth.logout,
          icon: const Icon(Icons.exit_to_app, color: Colors.white, size: 23),
        ),
      ],
    );
  }

  Widget _body() => LayoutBuilder(
    builder: (context, constraints) {
      final left = _stats == null ? _loadingState() : _statsContent(_stats!);
      if (constraints.maxWidth < 900) return left;
      return Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(flex: 75, child: left),
          const SizedBox(width: 12),
          Expanded(flex: 25, child: _chat()),
        ],
      );
    },
  );

  Widget _loadingState() => Center(
    child: _error == null
        ? const CircularProgressIndicator(color: _purple)
        : Text(_error!, style: _pixel(18)),
  );

  Widget _statsContent(Map<String, dynamic> stats) {
    final data = _StatsViewData.from(stats);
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
            child: SizedBox(
              width: 250,
              height: 48,
              child: ElevatedButton(
                onPressed: _goHome,
                style: ElevatedButton.styleFrom(
                  backgroundColor: _purple,
                  foregroundColor: Colors.white,
                  shape: const RoundedRectangleBorder(),
                  side: const BorderSide(color: Colors.black, width: 3),
                  textStyle: _pixel(17),
                ),
                child: const Text("Retourner à l'accueil"),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _horizontalTable(double minWidth, Widget child) => LayoutBuilder(
    builder: (context, constraints) => SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: SizedBox(
        width: constraints.maxWidth.clamp(minWidth, 2000).toDouble(),
        child: child,
      ),
    ),
  );

  Widget _gameTable(_StatsViewData data) => _StatsTable(
    headerGradient: const LinearGradient(colors: [_pink, _blue]),
    columns: const [
      'Durée\ndu jeu',
      'Nombre\nde tours',
      'Nombre de téléportations',
      'Tuiles visitées ≥ 1 fois (%)',
      'Portes utilisées (%)',
      'Sanctuaires utilisés (%)',
      'Nombre de\ndétenteurs du drapeau',
    ],
    flexes: const [10, 11, 18, 18, 15, 17, 17],
    rows: [data.gameValues],
  );

  Widget _playersTable(_StatsViewData data) => _StatsTable(
    headerGradient: const LinearGradient(colors: [_purple, _cyan]),
    columns: const [
      'Joueur',
      'Nombre\nde combats',
      'Nombre\nde victoires',
      'Nombre\nde défaites',
      'Total\nvies perdues',
      'Total\nvies prises',
      'Tuiles visitées (%)',
    ],
    flexes: const [27, 13, 13, 13, 13, 13, 18],
    rows: data.playerRows,
    avatars: data.avatars,
  );

  Widget _chat() => Container(
    clipBehavior: Clip.antiAlias,
    decoration: _panelDecoration(),
    child: Column(
      children: [
        Container(
          height: 45,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: _blue, width: 2)),
          ),
          child: Text('Chat', style: _pixel(15)),
        ),
        Expanded(
          child: ChatPanel(
            roomId: widget.roomId,
            playerName: widget.playerName,
          ),
        ),
      ],
    ),
  );

  Widget _framedPanel(Widget child) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(8),
    decoration: _panelDecoration(),
    child: SingleChildScrollView(child: child),
  );

  BoxDecoration _panelDecoration() => BoxDecoration(
    color: _panel,
    border: Border.all(color: _border, width: 2),
    borderRadius: BorderRadius.circular(9),
  );

  void _goHome() => Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute<void>(builder: (_) => const HomePage()),
    (_) => false,
  );
}

class _StatsTable extends StatelessWidget {
  const _StatsTable({
    required this.headerGradient,
    required this.columns,
    required this.flexes,
    required this.rows,
    this.avatars = const [],
  });

  final Gradient headerGradient;
  final List<String> columns;
  final List<int> flexes;
  final List<List<String>> rows;
  final List<String?> avatars;

  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(13),
    child: Column(
      children: [
        Container(
          height: 48,
          decoration: BoxDecoration(gradient: headerGradient),
          child: _tableRow(columns, header: true),
        ),
        ...rows.indexed.map(
          (entry) => Container(
            height: 68,
            color: entry.$1.isEven ? _rowColor : _alternateRow,
            child: _tableRow(
              entry.$2,
              avatar: entry.$1 < avatars.length ? avatars[entry.$1] : null,
            ),
          ),
        ),
      ],
    ),
  );

  Widget _tableRow(
    List<String> values, {
    bool header = false,
    String? avatar,
  }) => Row(
    children: List.generate(values.length, (index) {
      final content = index == 0 && avatar != null && !header
          ? Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text(values[index], overflow: TextOverflow.ellipsis),
                ),
                const SizedBox(width: 10),
                _avatar(avatar),
              ],
            )
          : Text(values[index], textAlign: TextAlign.center);
      return Expanded(
        flex: flexes[index],
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 3),
          child: DefaultTextStyle(
            style: header
                ? _pixel(9)
                : GoogleFonts.roboto(color: Colors.white, fontSize: 10),
            textAlign: TextAlign.center,
            child: Center(child: content),
          ),
        ),
      );
    }),
  );

  Widget _avatar(String source) => Image(
    image: source.startsWith('http')
        ? NetworkImage(source)
        : AssetImage(source),
    width: 34,
    height: 44,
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
  });

  factory _StatsViewData.from(Map<String, dynamic> stats) {
    final board = _map(stats['board']);
    final tiles = board['tiles'] is List ? board['tiles'] as List : const [];
    final players = stats['playersStats'] is List
        ? stats['playersStats'] as List
        : const [];
    final start = DateTime.tryParse('${stats['startTime']}');
    final end = DateTime.tryParse('${stats['endTime']}');
    final duration = start != null && end != null
        ? end.difference(start)
        : null;
    final totalDoors = tiles.where((tile) {
      final type = _map(tile)['type'];
      return type == 'ClosedDoor' || type == 'OpenedDoor';
    }).length;
    final sanctuaryTiles = tiles.where((tile) {
      final items = _map(tile)['items'];
      return items is List &&
          items.any((item) {
            final type = _map(item)['type'];
            return type == 'FightSanctuary' || type == 'HealingSanctuary';
          });
    }).length;
    final rows = <List<String>>[];
    final avatars = <String?>[];
    for (final entry in players) {
      final pair = entry is List ? entry : const [];
      final stat = pair.length > 1 ? _map(pair[1]) : <String, dynamic>{};
      final player = _map(stat['player']);
      rows.add([
        '${player['characterName'] ?? 'Joueur'}',
        '${_number(stat['nCombats'])}',
        '${_number(stat['nVictories'])}',
        '${_number(stat['nCombats']) - _number(stat['nVictories'])}',
        '${_number(stat['nTotalLostHP'])}',
        '${_number(stat['nTotalTakenHP'])}',
        _percent(_listLength(stat['visitedTiles']), tiles.length),
      ]);
      avatars.add(_lightAvatarPath(_map(player['avatarSelected'])['avatar']));
    }
    final totalSanctuaries = sanctuaryTiles ~/ 4;
    return _StatsViewData(
      gameValues: [
        duration == null ? 'N/A' : _formatDuration(duration),
        '${_number(stats['nTurns'])}',
        _optionalCount(stats['nTeleportations']),
        _percent(_listLength(stats['visitedTiles']), tiles.length),
        _percent(_listLength(stats['usedDoors']), totalDoors),
        _percent(_listLength(stats['visitedSanctuaries']), totalSanctuaries),
        _optionalListCount(stats['flagHolders']),
      ],
      playerRows: rows,
      avatars: avatars,
    );
  }

  final List<String> gameValues;
  final List<List<String>> playerRows;
  final List<String?> avatars;
}

int _number(dynamic value) => value is num ? value.toInt() : 0;
int _listLength(dynamic value) => value is List ? value.length : 0;
String _optionalCount(dynamic value) =>
    value == null || _number(value) == 0 ? 'N/A' : '${_number(value)}';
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

TextStyle _pixel(double size) => GoogleFonts.pixelifySans(
  color: Colors.white,
  fontSize: size,
  fontWeight: FontWeight.bold,
);
