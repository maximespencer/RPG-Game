import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../home/home_page.dart';

class StatsPage extends StatefulWidget {
  const StatsPage({required this.roomId, super.key});
  final String roomId;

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
    backgroundColor: const Color(0xFF070713),
    appBar: AppBar(
      title: const Text('Statistiques de la partie'),
      automaticallyImplyLeading: false,
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pushAndRemoveUntil(
            MaterialPageRoute<void>(builder: (_) => const HomePage()),
            (_) => false,
          ),
          child: const Text('Accueil'),
        ),
      ],
    ),
    body: Center(
      child: _stats == null
          ? _error == null
                ? const CircularProgressIndicator()
                : Text(_error!, style: _style(18))
          : _content(),
    ),
  );

  Widget _content() {
    final players = _stats!['playersStats'];
    final rows = players is List ? players : const [];
    final board = _map(_stats!['board']);
    final tiles = board['tiles'] is List ? board['tiles'] as List : const [];
    final start = DateTime.tryParse('${_stats!['startTime']}');
    final end = DateTime.tryParse('${_stats!['endTime']}');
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
    final totalSanctuaries = sanctuaryTiles ~/ 4;

    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(
        children: [
          Text('Fin de la partie', style: _style(34)),
          const SizedBox(height: 20),
          Wrap(
            spacing: 20,
            runSpacing: 12,
            alignment: WrapAlignment.center,
            children: [
              _stat(
                'Durée du jeu',
                duration == null ? '—' : _formatDuration(duration),
              ),
              _stat('Nombre de tours', '${_stats!['nTurns'] ?? 0}'),
              _stat(
                'Nombre de téléportations',
                _optionalCount(_stats!['nTeleportations']),
              ),
              _stat(
                'Tuiles visitées ≥ 1 fois (%)',
                _percent(_listLength(_stats!['visitedTiles']), tiles.length),
              ),
              _stat(
                'Portes utilisées (%)',
                _percent(_listLength(_stats!['usedDoors']), totalDoors),
              ),
              _stat(
                'Sanctuaires utilisés (%)',
                _percent(
                  _listLength(_stats!['visitedSanctuaries']),
                  totalSanctuaries,
                ),
              ),
              _stat(
                'Nombre de détenteurs du drapeau',
                _optionalListCount(_stats!['flagHolders']),
              ),
            ],
          ),
          const SizedBox(height: 24),
          DataTable(
            columns: const [
              DataColumn(label: Text('Joueur')),
              DataColumn(label: Text('Nombre de combats')),
              DataColumn(label: Text('Nombre de victoires')),
              DataColumn(label: Text('Nombre de défaites')),
              DataColumn(label: Text('Total vies perdues')),
              DataColumn(label: Text('Total vies prises')),
              DataColumn(label: Text('Tuiles visitées (%)')),
            ],
            rows: rows.map<DataRow>((entry) {
              final pair = entry is List ? entry : const [];
              final stat = pair.length > 1
                  ? _map(pair[1])
                  : <String, dynamic>{};
              final player = _map(stat['player']);
              return DataRow(
                cells: [
                  DataCell(Text('${player['characterName'] ?? 'Joueur'}')),
                  DataCell(Text('${stat['nCombats'] ?? 0}')),
                  DataCell(Text('${stat['nVictories'] ?? 0}')),
                  DataCell(
                    Text(
                      '${_number(stat['nCombats']) - _number(stat['nVictories'])}',
                    ),
                  ),
                  DataCell(Text('${stat['nTotalLostHP'] ?? 0}')),
                  DataCell(Text('${stat['nTotalTakenHP'] ?? 0}')),
                  DataCell(
                    Text(
                      _percent(_listLength(stat['visitedTiles']), tiles.length),
                    ),
                  ),
                ],
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  int _number(dynamic value) => value is num ? value.toInt() : 0;
  int _listLength(dynamic value) => value is List ? value.length : 0;
  String _optionalCount(dynamic value) =>
      value == null ? 'N/A' : '${_number(value)}';
  String _optionalListCount(dynamic value) =>
      value is List ? '${value.length}' : 'N/A';
  String _percent(int amount, int total) =>
      total == 0 ? 'N/A' : '${(amount / total * 100).toStringAsFixed(1)}%';
  String _formatDuration(Duration duration) =>
      '${duration.inMinutes.toString().padLeft(2, '0')}:${(duration.inSeconds % 60).toString().padLeft(2, '0')}';

  Widget _stat(String label, String value) => Container(
    width: 190,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: const Color(0xE6141428),
      border: Border.all(color: const Color(0xFF7900BF), width: 2),
    ),
    child: Column(
      children: [
        Text(label, style: _style(15)),
        Text(value, style: _style(23)),
      ],
    ),
  );
}

Map<String, dynamic> _map(dynamic value) => value is Map
    ? value.map((key, item) => MapEntry(key.toString(), item))
    : <String, dynamic>{};

TextStyle _style(double size) => GoogleFonts.pixelifySans(
  color: Colors.white,
  fontSize: size,
  fontWeight: FontWeight.bold,
);
