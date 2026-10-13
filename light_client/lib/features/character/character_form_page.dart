import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/theme/app_palette.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../waiting/waiting_room_page.dart';
import 'character_draft.dart';
import 'character_game_service.dart';

class CharacterFormPage extends StatefulWidget {
  const CharacterFormPage({
    this.mapId,
    this.roomId,
    this.maxPlayers,
    this.gameMode,
    this.gameService,
    super.key,
  }) : assert(mapId != null || roomId != null);

  final String? mapId;
  final String? roomId;
  final int? maxPlayers;
  final String? gameMode;
  final CharacterGameService? gameService;

  @override
  State<CharacterFormPage> createState() => _CharacterFormPageState();
}

/// The heavy character form's three modals; each shows one message at a time.
enum _AlertSlot { error, mapDeleted, gameLocked }

enum _LockedChoice { retry, quit }

class _CharacterFormPageState extends State<CharacterFormPage> {
  static const _gameLocked = 'La partie est verrouillée.';

  final _draft = CharacterDraft();
  final _name = TextEditingController();
  late final _gameService = widget.gameService ?? CharacterGameService();
  final _subscriptions = <StreamSubscription<Object?>>[];
  final _alerts = <_AlertSlot, Route<Object?>>{};
  List<int> _availableAvatars = List.generate(12, (index) => index + 1);
  bool _nameEdited = false;
  bool _saving = false;
  bool _locked = false;

  @override
  void initState() {
    super.initState();
    _subscriptions.addAll([
      _gameService.gameLocks.listen((message) {
        _locked = true;
        _showGameLocked(message);
      }),
      _gameService.organizerDepartures.listen((message) {
        _locked = true;
        _showGameLocked(message, organizerLeft: true);
      }),
      _gameService.gameUnlocks.listen((_) => _locked = false),
      _gameService.deletedMaps.listen((mapId) {
        if (mapId == widget.mapId) _showMapDeleted();
      }),
    ]);
    _gameService.watch().catchError(
      (_) => _showError('Impossible de joindre le serveur.'),
    );
    if (widget.roomId case final roomId?) {
      _availableAvatars = const [];
      _subscriptions.add(
        _gameService.availableAvatars.listen((avatars) {
          if (mounted) setState(() => _availableAvatars = avatars);
        }),
      );
      _gameService
          .prepareJoin(roomId)
          .catchError((_) => _showError('Impossible de joindre le serveur.'));
    }
  }

  @override
  void dispose() {
    _name.dispose();
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _gameService.dispose();
    super.dispose();
  }

  /// Opens [slot]'s modal, replacing the one already there, like the heavy
  /// form assigning a new message. Null when it was replaced or dismissed.
  Future<T?> _alert<T>(
    _AlertSlot slot,
    String message, {
    PixelAlertType type = PixelAlertType.error,
    Map<String, T>? buttons,
  }) async {
    if (!mounted) return null;
    final navigator = Navigator.of(context, rootNavigator: true);
    final previous = _alerts.remove(slot);
    if (previous != null && previous.isActive) navigator.removeRoute(previous);
    final route = pixelAlertRoute<T>(
      context,
      message: message,
      type: type,
      buttons: buttons,
    );
    _alerts[slot] = route;
    final result = await navigator.push(route);
    if (_alerts[slot] != route) return null;
    _alerts.remove(slot);
    return result;
  }

  void _showError(String message) => _alert<void>(_AlertSlot.error, message);

  Future<void> _showMapDeleted() async {
    await _alert<void>(
      _AlertSlot.mapDeleted,
      'La carte que vous aviez choisie a été supprimée.',
    );
    if (mounted) Navigator.of(context).pop();
  }

  // A cancelled game can't be retried: the only way out is back to the list.
  Future<void> _showGameLocked(
    String message, {
    bool organizerLeft = false,
  }) async {
    final choice = await _alert(
      _AlertSlot.gameLocked,
      message,
      type: PixelAlertType.warning,
      buttons: {
        if (!organizerLeft) 'Réessayer': _LockedChoice.retry,
        'Quitter': _LockedChoice.quit,
      },
    );
    if (choice == _LockedChoice.quit && mounted) Navigator.of(context).pop();
  }

  bool _isTaken(int avatar) =>
      widget.roomId != null && !_availableAvatars.contains(avatar);

  Future<void> _save() async {
    if (!_canSubmit) return;
    if (_locked) {
      _showGameLocked(_gameLocked);
      return;
    }

    setState(() => _saving = true);
    try {
      final session = await _gameService.save(
        draft: _draft,
        mapId: widget.mapId,
        roomId: widget.roomId,
        maxPlayers: widget.maxPlayers,
        gameMode: widget.gameMode,
      );
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => WaitingRoomPage(session: session)),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _saving = false);
      // A refused join because the game is locked already opens that modal.
      if (error is GameRequestException && error.locked) return;
      _showError(
        error is GameRequestException
            ? error.message
            : 'Impossible d’enregistrer le personnage.',
      );
    }
  }

  bool get _nameErrorShown => _nameEdited && _draft.nameError != null;

  // What still keeps Enregistrer disabled, shown next to it (the heavy form's
  // order and wording). A name rule already shown under the field is not
  // repeated: the line moves on to the next thing missing.
  String? get _missingField {
    if (_draft.nameError case final error? when !_nameErrorShown) return error;
    if (_draft.bonus == null || _draft.combat == null) {
      return 'Veuillez choisir les attributs';
    }
    final avatar = _draft.avatar;
    if (avatar == null) return 'Veuillez choisir votre avatar';
    if (_isTaken(avatar)) return 'Cet avatar est déjà choisi';
    return null;
  }

  bool get _canSubmit => !_nameErrorShown && _missingField == null;

  void _changeDraft(bool random) {
    setState(() {
      if (random) {
        _draft.randomize(availableAvatars: _availableAvatars);
      } else {
        _draft.reset();
      }
      _name.text = _draft.name;
      _nameEdited = random;
    });
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return GameSelectionScaffold(
      title: 'CREER UN PERSONNAGE',
      child: DefaultTextStyle(
        style: GoogleFonts.spaceMono(color: palette.onBackground, fontSize: 14),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 800;
            final gallery = _panel(palette, _gallery(), decorate: !wide);
            final editor = _panel(palette, _editor(palette), decorate: !wide);
            return SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: wide
                  ? Stack(
                      children: [
                        Positioned.fill(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Expanded(
                                flex: 3,
                                child: _panel(palette, const SizedBox()),
                              ),
                              const SizedBox(width: 24),
                              Expanded(
                                flex: 7,
                                child: _panel(palette, const SizedBox()),
                              ),
                            ],
                          ),
                        ),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(flex: 3, child: gallery),
                            const SizedBox(width: 24),
                            Expanded(flex: 7, child: editor),
                          ],
                        ),
                      ],
                    )
                  : Column(
                      children: [gallery, const SizedBox(height: 16), editor],
                    ),
            );
          },
        ),
      ),
    );
  }

  Widget _panel(AppPalette palette, Widget child, {bool decorate = true}) =>
      Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: decorate
            ? BoxDecoration(
                color: palette.glassBase.withValues(alpha: 0.6),
                border: Border.all(
                  color: palette.glassBorder.withValues(alpha: 0.4),
                  width: 2,
                ),
                borderRadius: BorderRadius.circular(8),
                boxShadow: const [
                  BoxShadow(color: Colors.black45, blurRadius: 20),
                ],
              )
            : null,
        child: child,
      );

  Widget _gallery() => Column(
    children: [
      const Text(
        'Choisissez votre avatar',
        style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
      ),
      const SizedBox(height: 20),
      GridView.count(
        crossAxisCount: 3,
        mainAxisSpacing: 20,
        crossAxisSpacing: 20,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        children: List.generate(12, (index) {
          final avatar = index + 1;
          final selected = _draft.avatar == avatar;
          final taken =
              widget.roomId != null && !_availableAvatars.contains(avatar);
          return Semantics(
            label: 'Avatar $avatar',
            selected: selected,
            enabled: !taken,
            button: true,
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: taken
                  ? null
                  : () => setState(() => _draft.avatar = avatar),
              child: Container(
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: selected
                        ? const Color(0xFF00AAFF)
                        : Colors.transparent,
                    width: 3,
                  ),
                  boxShadow: selected
                      ? const [
                          BoxShadow(color: Color(0xFF00AAFF), blurRadius: 10),
                        ]
                      : [],
                ),
                child: ClipOval(
                  child: ColorFiltered(
                    colorFilter: taken
                        ? const ColorFilter.matrix(<double>[
                            0.2126,
                            0.7152,
                            0.0722,
                            0,
                            0,
                            0.2126,
                            0.7152,
                            0.0722,
                            0,
                            0,
                            0.2126,
                            0.7152,
                            0.0722,
                            0,
                            0,
                            0,
                            0,
                            0,
                            0.5,
                            0,
                          ])
                        : const ColorFilter.mode(
                            Colors.transparent,
                            BlendMode.dst,
                          ),
                    child: Image.asset(
                      'assets/avatars/avatar$avatar.webp',
                      fit: BoxFit.cover,
                    ),
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    ],
  );

  Widget _editor(AppPalette palette) => Column(
    children: [
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 160,
                  height: 110,
                  decoration: BoxDecoration(
                    border: Border.all(color: Colors.black, width: 3),
                  ),
                  child: _draft.avatar == null || _isTaken(_draft.avatar!)
                      ? null
                      : Image.asset(
                          'assets/avatars/avatar${_draft.avatar}.webp',
                          fit: BoxFit.cover,
                        ),
                ),

                const SizedBox(height: 8),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 400),
                  child: TextField(
                    controller: _name,
                    maxLength: 15,
                    style: GoogleFonts.spaceMono(
                      color: palette.onBackground,
                      fontSize: 15,
                    ),
                    onChanged: (value) => setState(() {
                      _draft.name = value;
                      _nameEdited = true;
                    }),
                    decoration: InputDecoration(
                      isDense: true,
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      hintText: 'Nom du personnage...',
                      errorText: _nameEdited ? _draft.nameError : null,
                      errorStyle: _errorStyle,
                      errorMaxLines: 3,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 16),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              _button(
                'Réinitialiser',
                Icons.restart_alt,
                () => _changeDraft(false),
                color: const Color(0xFFF72585),
              ),
              const SizedBox(height: 8),
              _button('Aléatoire', Icons.casino, () => _changeDraft(true)),
            ],
          ),
        ],
      ),
      const SizedBox(height: 8),
      LayoutBuilder(
        builder: (context, constraints) {
          final bonus = Column(
            children: [
              const Text("Choisissez votre bonus d'attribut (+2):"),
              const SizedBox(height: 6),
              _option(
                'Vie (${_draft.life})',
                Icons.favorite,
                _draft.bonus == AttributeBonus.life,
                () => setState(() => _draft.bonus = AttributeBonus.life),
                'Points de vie du personnage, détermine combien de dégâts il peut encaisser.',
              ),
              _option(
                'Rapidité (${_draft.speed})',
                Icons.bolt,
                _draft.bonus == AttributeBonus.speed,
                () => setState(() => _draft.bonus = AttributeBonus.speed),
                "Vitesse du personnage, influence le mouvement par tour ainsi que l'ordre des joueurs.",
              ),
            ],
          );
          final dice = Column(
            children: [
              const Text('Choisissez votre maitrise en combat (D6):'),
              const SizedBox(height: 6),
              _option(
                'Attaque (4 + ${_draft.attackDie})',
                Icons.sports_mma,
                _draft.combat == CombatBonus.attack,
                () => setState(() => _draft.combat = CombatBonus.attack),
                "Force d'attaque, influence les dégâts infligés aux ennemis.",
              ),
              _option(
                'Défense (4 + ${_draft.defenseDie})',
                Icons.shield,
                _draft.combat == CombatBonus.defense,
                () => setState(() => _draft.combat = CombatBonus.defense),
                'Capacité à réduire les dégâts et bloquer les attaques.',
              ),
            ],
          );
          return constraints.maxWidth >= 440
              ? Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: bonus),
                    const SizedBox(width: 16),
                    Expanded(child: dice),
                  ],
                )
              : Column(children: [bonus, const SizedBox(height: 16), dice]);
        },
      ),
      const SizedBox(height: 8),
      Row(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          if (_missingField case final missing?) ...[
            Flexible(
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.black.withValues(alpha: 0.4),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(missing, style: _errorStyle),
              ),
            ),
            const SizedBox(width: 16),
          ],
          _button(
            _saving ? 'Enregistrement...' : 'Enregistrer',
            Icons.save,
            _saving || !_canSubmit ? null : _save,
          ),
        ],
      ),
    ],
  );

  // The heavy form's field error: warning pink, 0.9rem.
  static final _errorStyle = GoogleFonts.spaceMono(
    color: const Color(0xFFF72585),
    fontSize: 14.4,
  );

  Widget _option(
    String label,
    IconData icon,
    bool selected,
    VoidCallback action,
    String help,
  ) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Tooltip(
      message: help,
      child: SizedBox(
        width: double.infinity,
        child: Semantics(
          selected: selected,
          child: OutlinedButton.icon(
            onPressed: action,
            icon: Icon(icon),
            label: Text(label),
            style: OutlinedButton.styleFrom(
              backgroundColor: selected ? AppTheme.midBlue : Colors.white,
              foregroundColor: Colors.black,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              shape: const RoundedRectangleBorder(),
              side: const BorderSide(color: Colors.black, width: 3),
              textStyle: GoogleFonts.spaceMono(
                fontWeight: FontWeight.w700,
                fontSize: 15,
              ),
            ),
          ),
        ),
      ),
    ),
  );

  Widget _button(
    String label,
    IconData icon,
    VoidCallback? action, {
    Color color = AppTheme.purple,
  }) => OutlinedButton.icon(
    onPressed: action,
    icon: Icon(icon),
    label: Text(label),
    style: OutlinedButton.styleFrom(
      foregroundColor: Colors.white,
      backgroundColor: color,
      disabledBackgroundColor: color.withValues(alpha: 0.4),
      disabledForegroundColor: Colors.white54,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      shape: const RoundedRectangleBorder(),
      side: const BorderSide(color: Colors.black, width: 3),
      textStyle: GoogleFonts.spaceMono(
        fontWeight: FontWeight.w700,
        fontSize: 15,
      ),
    ),
  );
}
