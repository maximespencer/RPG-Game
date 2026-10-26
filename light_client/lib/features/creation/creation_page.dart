import 'dart:convert';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/game_mode_label.dart';
import '../../shared/game_access.dart';
import '../../shared/network/app_socket.dart';
import '../../shared/network/socket_events.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import 'data/visible_maps_service.dart';
import 'data/visible_map.dart';
import '../character/character_form_page.dart';
import 'map_state_badge.dart';

class CreationPage extends StatefulWidget {
  const CreationPage({super.key, this.mapsService, this.appSocket});

  final VisibleMapsService? mapsService;
  final AppSocket? appSocket;

  @override
  State<CreationPage> createState() => _CreationPageState();
}

class _CreationPageState extends State<CreationPage> {
  late final _visibleMapsService = widget.mapsService ?? VisibleMapsService();
  late final AppSocket _socket = widget.appSocket ?? AppSocket.instance;
  List<VisibleMap> _maps = [];
  String? _alertMessage;
  bool _loading = true;
  bool _failed = false;
  bool _requestInProgress = false;
  // A change announced while a fetch runs may not be in that fetch's result.
  bool _reloadPending = false;
  GameAccess _access = GameAccess.publicGame;

  @override
  void dispose() {
    _socket.off(SocketEvents.mapsChanged, _onMapsChanged);
    _visibleMapsService.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _socket.on(SocketEvents.mapsChanged, _onMapsChanged);
    // Live updates are best-effort; pull-to-refresh still works without them.
    _socket.connect().catchError((Object _) {});
    _loadMaps();
  }

  void _onMapsChanged(dynamic _) => _reloadSilently();

  void _runPendingReload() {
    if (!_reloadPending || !mounted) return;
    _reloadPending = false;
    _reloadSilently();
  }

  // 3.6.2.26. Keeps the current grid on screen while refetching: no spinner
  // flash on every remote change.
  Future<void> _reloadSilently() async {
    if (_requestInProgress) {
      _reloadPending = true;
      return;
    }
    _requestInProgress = true;
    try {
      final maps = await _visibleMapsService.fetchPlayableMaps();
      if (!mounted) return;
      setState(() {
        _maps = maps;
        _failed = false;
        _alertMessage = maps.isEmpty
            ? AppLocalizations.of(context).noMapsAvailable
            : null;
      });
    } catch (_) {
      // Keep what is shown; the next change or a pull-to-refresh retries.
    } finally {
      _requestInProgress = false;
      _runPendingReload();
    }
  }

  Future<void> _loadMaps() async {
    if (_requestInProgress) return;
    _requestInProgress = true;
    setState(() {
      _loading = true;
      _failed = false;
      _alertMessage = null;
    });
    try {
      final maps = await _visibleMapsService.fetchPlayableMaps();
      if (!mounted) return;
      setState(() {
        _maps = maps;
        _loading = false;
        _alertMessage = maps.isEmpty
            ? AppLocalizations.of(context).noMapsAvailable
            : null;
      });
    } catch (error) {
      if (mounted) {
        setState(() {
          _loading = false;
          _failed = true;
          final l10n = AppLocalizations.of(context);
          _alertMessage = error is VisibleMapsException && error.sessionExpired
              ? l10n.errorSessionExpired
              : l10n.mapsFetchError;
        });
      }
    } finally {
      _requestInProgress = false;
      _runPendingReload();
    }
  }

  @override
  Widget build(BuildContext context) {
    return GameSelectionScaffold(
      title: AppLocalizations.of(context).creationTitle,
      alertMessage: _alertMessage,
      child: _loading
          ? const Center(child: CircularProgressIndicator())
          : _failed
          ? Center(
              child: TextButton(
                onPressed: _loadMaps,
                child: Text(AppLocalizations.of(context).retryButton),
              ),
            )
          : Column(
              children: [
                _AccessPicker(
                  access: _access,
                  onChanged: (access) => setState(() => _access = access),
                ),
                Expanded(
                  child: RefreshIndicator(
                    onRefresh: _loadMaps,
                    child: _VisibleMapsGrid(maps: _maps, access: _access),
                  ),
                ),
              ],
            ),
    );
  }
}

class _AccessPicker extends StatelessWidget {
  const _AccessPicker({required this.access, required this.onChanged});

  final GameAccess access;
  final ValueChanged<GameAccess> onChanged;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      child: Semantics(
        label: l10n.gameAccessLabel,
        child: SegmentedButton<GameAccess>(
          segments: [
            ButtonSegment(
              value: GameAccess.publicGame,
              label: Text(l10n.gameAccessPublic),
            ),
            ButtonSegment(
              value: GameAccess.friendsOnly,
              label: Text(l10n.gameAccessFriendsOnly),
            ),
          ],
          selected: {access},
          onSelectionChanged: (selection) => onChanged(selection.first),
          showSelectedIcon: false,
        ),
      ),
    );
  }
}

class _VisibleMapsGrid extends StatelessWidget {
  const _VisibleMapsGrid({required this.maps, required this.access});

  final List<VisibleMap> maps;
  final GameAccess access;

  @override
  Widget build(BuildContext context) {
    return GridView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(20),
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: 350,
        mainAxisExtent: 400,
        crossAxisSpacing: 25,
        mainAxisSpacing: 25,
      ),
      itemCount: maps.length,
      itemBuilder: (context, index) =>
          _MapCard(map: maps[index], access: access),
    );
  }
}

class _MapCard extends StatelessWidget {
  const _MapCard({required this.map, required this.access});

  final VisibleMap map;
  final GameAccess access;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: map.description,
      preferBelow: false,
      decoration: BoxDecoration(
        color: AppTheme.purple,
        border: Border.all(color: Colors.black, width: 3),
      ),
      textStyle: const TextStyle(
        color: AppTheme.white,
        fontWeight: FontWeight.w700,
      ),
      child: Material(
        color: AppTheme.midBlue,
        child: InkWell(
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(
              builder: (_) => CharacterFormPage(mapId: map.id, access: access),
            ),
          ),
          child: Column(
            children: [
              _CardHeader(size: map.size, state: map.state),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: _MapImage(image: map.image)),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            map.name,
                            style: const TextStyle(
                              color: AppTheme.white,
                              fontSize: 25,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          Text(
                            gameModeLabel(context, map.mode),
                            style: const TextStyle(
                              color: AppTheme.textMuted,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            AppLocalizations.of(context)
                                .mapOwnedBy(map.ownerUsername ?? '—'),
                            style: const TextStyle(
                              color: AppTheme.textMuted,
                              fontSize: 16,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              _CardFooter(lastModified: map.lastModified),
            ],
          ),
        ),
      ),
    );
  }
}

class _CardHeader extends StatelessWidget {
  const _CardHeader({required this.size, required this.state});

  final int size;
  final String state;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 42,
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      alignment: Alignment.centerLeft,
      decoration: const BoxDecoration(
        color: AppTheme.darkBlue,
        border: Border(bottom: BorderSide(color: Colors.black, width: 3)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            '${size}x$size',
            style: const TextStyle(
              color: AppTheme.white,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(width: 8),
          // Grid cards are narrow on phones: shrink the badge rather than overflow.
          Flexible(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              alignment: Alignment.centerRight,
              child: MapStateBadge(state: state),
            ),
          ),
        ],
      ),
    );
  }
}

class _CardFooter extends StatelessWidget {
  const _CardFooter({required this.lastModified});

  final String lastModified;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: const BoxDecoration(
        color: AppTheme.darkBlue,
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
      ),
      child: Text(
        AppLocalizations.of(context).lastModifiedLabel(lastModified),
        style: const TextStyle(color: AppTheme.white, fontSize: 16),
      ),
    );
  }
}

class _MapImage extends StatelessWidget {
  const _MapImage({required this.image});

  final String image;

  @override
  Widget build(BuildContext context) {
    final base64Data = image.contains(',') ? image.split(',').last : image;
    try {
      return Image.memory(
        base64Decode(base64Data),
        fit: BoxFit.cover,
        errorBuilder: (_, error, stackTrace) =>
            const Icon(Icons.broken_image_outlined),
      );
    } on FormatException {
      return const ColoredBox(color: AppTheme.surfaceBright);
    }
  }
}
