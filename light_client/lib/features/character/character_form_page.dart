import 'dart:async';

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../waiting/waiting_room_page.dart';
import 'character_draft.dart';
import 'character_game_service.dart';

class CharacterFormPage extends StatefulWidget {
  const CharacterFormPage({this.mapId, this.roomId, this.maxPlayers, super.key})
    : assert(mapId != null || roomId != null);

  final String? mapId;
  final String? roomId;
  final int? maxPlayers;

  @override
  State<CharacterFormPage> createState() => _CharacterFormPageState();
}

class _CharacterFormPageState extends State<CharacterFormPage> {
  final _draft = CharacterDraft();
  final _name = TextEditingController();
  final _gameService = CharacterGameService();
  StreamSubscription<List<int>>? _avatarsSubscription;
  List<int> _availableAvatars = List.generate(12, (index) => index + 1);
  bool _nameEdited = false;
  bool _saving = false;
  String? _formError;

  @override
  void initState() {
    super.initState();
    if (widget.roomId case final roomId?) {
      _availableAvatars = const [];
      _avatarsSubscription = _gameService.availableAvatars.listen((avatars) {
        if (!mounted) return;
        setState(() {
          _availableAvatars = avatars;
          if (_draft.avatar != null && !avatars.contains(_draft.avatar)) {
            _draft.avatar = null;
            _formError = 'Cet avatar est déjà choisi.';
          }
        });
      });
      _gameService.prepareJoin(roomId).catchError((_) {
        if (mounted) {
          setState(() => _formError = 'Impossible de joindre le serveur.');
        }
      });
    }
  }

  @override
  void dispose() {
    _name.dispose();
    _avatarsSubscription?.cancel();
    _gameService.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _nameEdited = true;
      _formError = _validationError;
    });
    if (_formError != null) return;

    setState(() => _saving = true);
    try {
      final session = await _gameService.save(
        draft: _draft,
        mapId: widget.mapId,
        roomId: widget.roomId,
        maxPlayers: widget.maxPlayers,
      );
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => WaitingRoomPage(session: session)),
      );
    } catch (error) {
      if (mounted) {
        setState(() {
          _saving = false;
          _formError = error is GameRequestException
              ? error.message
              : 'Impossible d’enregistrer le personnage.';
        });
      }
    }
  }

  String? get _validationError {
    if (_draft.nameError case final error?) return error;
    if (_draft.avatar == null) return 'Veuillez choisir un avatar.';
    if (_draft.bonus == null || _draft.combat == null) {
      return 'Veuillez choisir les deux attributs.';
    }
    return null;
  }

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
    return GameSelectionScaffold(
      title: 'CREER UN PERSONNAGE',
      child: DefaultTextStyle(
        style: GoogleFonts.spaceMono(color: Colors.white, fontSize: 14),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 800;
            final gallery = _panel(_gallery(), decorate: !wide);
            final editor = _panel(_editor(), decorate: !wide);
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
                                child: _panel(const SizedBox()),
                              ),
                              const SizedBox(width: 24),
                              Expanded(
                                flex: 7,
                                child: _panel(const SizedBox()),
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

  Widget _panel(Widget child, {bool decorate = true}) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: decorate
        ? BoxDecoration(
            color: const Color(0x99141428),
            border: Border.all(color: const Color(0x66636463), width: 2),
            borderRadius: BorderRadius.circular(8),
            boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 20)],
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

  Widget _editor() => Column(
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
                  child: _draft.avatar == null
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
                      color: Colors.white,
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
      if (_formError != null)
        Text(
          _formError!,
          style: const TextStyle(color: Color(0xFFFF5B8D)),
          textAlign: TextAlign.center,
        ),
      Align(
        alignment: Alignment.centerRight,
        child: _button(
          _saving ? 'Enregistrement...' : 'Enregistrer',
          Icons.save,
          _saving ? null : _save,
        ),
      ),
    ],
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
