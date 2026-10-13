import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/game_mode_label.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import 'data/visible_maps_service.dart';
import 'data/visible_map.dart';
import '../character/character_form_page.dart';

class CreationPage extends StatefulWidget {
  const CreationPage({super.key});

  @override
  State<CreationPage> createState() => _CreationPageState();
}

class _CreationPageState extends State<CreationPage> {
  final _visibleMapsService = VisibleMapsService();
  StreamSubscription<List<VisibleMap>>? _mapsSubscription;
  List<VisibleMap> _maps = [];
  String? _alertMessage;
  bool _loading = true;
  bool _failed = false;
  bool _requestInProgress = false;

  @override
  void dispose() {
    _mapsSubscription?.cancel();
    _visibleMapsService.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _mapsSubscription = _visibleMapsService.updates.listen(
      _applyMaps,
      onError: (_) {
        if (mounted) {
          setState(() {
            _failed = true;
            _loading = false;
            _alertMessage =
                'Impossible de recevoir les mises à jour des cartes.';
          });
        }
      },
    );
    _visibleMapsService.watch();
    _loadMaps();
  }

  void _applyMaps(List<VisibleMap> maps) {
    if (!mounted) return;
    setState(() {
      _maps = maps;
      _loading = false;
      _failed = false;
      _alertMessage = maps.isEmpty
          ? AppLocalizations.of(context).noMapsAvailable
          : null;
    });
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
      final maps = await _visibleMapsService.fetchVisibleMaps();
      if (!mounted) return;
      _applyMaps(maps);
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _failed = true;
          _alertMessage = AppLocalizations.of(context).mapsFetchError;
        });
      }
    } finally {
      _requestInProgress = false;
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
          : RefreshIndicator(
              onRefresh: _loadMaps,
              child: _VisibleMapsGrid(maps: _maps),
            ),
    );
  }
}

class _VisibleMapsGrid extends StatelessWidget {
  const _VisibleMapsGrid({required this.maps});

  final List<VisibleMap> maps;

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
      itemBuilder: (context, index) => _MapCard(map: maps[index]),
    );
  }
}

class _MapCard extends StatelessWidget {
  const _MapCard({required this.map});

  final VisibleMap map;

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
              builder: (_) => CharacterFormPage(mapId: map.id),
            ),
          ),
          child: Column(
            children: [
              _CardHeader(size: map.size),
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
  const _CardHeader({required this.size});

  final int size;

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
      child: Text(
        '${size}x$size',
        style: const TextStyle(
          color: AppTheme.white,
          fontWeight: FontWeight.w900,
        ),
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
