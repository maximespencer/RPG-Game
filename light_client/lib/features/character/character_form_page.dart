import 'dart:async';
import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/game_access.dart';
import '../../shared/theme/app_palette.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../wallet/wallet_scope.dart';
import '../game/game_in_progress_route.dart';
import '../auth/auth_scope.dart';
import '../tutorial/tutorial_step.dart';
import '../tutorial/tutorial_target.dart';
import '../waiting/waiting_room_page.dart';
import 'character_draft.dart';
import 'character_game_service.dart';

class CharacterFormPage extends StatefulWidget {
  const CharacterFormPage({
    this.mapId,
    this.roomId,
    this.maxPlayers,
    this.gameMode,
    this.inProgress = false,
    this.gameService,
    this.access = GameAccess.publicGame,
    super.key,
  }) : assert(mapId != null || roomId != null),
       assert(!inProgress || roomId != null);

  final String? mapId;
  final String? roomId;
  final int? maxPlayers;
  final String? gameMode;

  /// Joining [roomId] after its start (drop-in): saving goes straight into the
  /// game instead of the waiting room.
  final bool inProgress;
  final CharacterGameService? gameService;
  final GameAccess access;

  @override
  State<CharacterFormPage> createState() => _CharacterFormPageState();
}

String localizedGameRequestError(
  AppLocalizations l10n,
  GameRequestErrorCode code,
) => switch (code) {
  GameRequestErrorCode.locked => l10n.gameLockedMessage,
  GameRequestErrorCode.timeout => l10n.serverNotResponding,
  GameRequestErrorCode.avatarTaken => l10n.avatarAlreadyChosen,
  GameRequestErrorCode.playerNotFound => l10n.gamePlayerNotFound,
  GameRequestErrorCode.blockedDenied => l10n.friendsBlockedDenied,
  GameRequestErrorCode.entryCancelled => l10n.friendsEntryCancelled,
  GameRequestErrorCode.accessDenied => l10n.gameFriendsOnlyDenied,
  GameRequestErrorCode.insufficientFunds => l10n.entryFeeInsufficientFunds,
  GameRequestErrorCode.server => l10n.serverErrorMessage,
};

/// The heavy character form's three modals; each shows one message at a time.
enum _AlertSlot { error, mapDeleted, gameLocked }

enum _LockedChoice { retry, quit }

class _CharacterFormPageState extends State<CharacterFormPage> {
  final _draft = CharacterDraft();
  late final _gameService = widget.gameService ?? CharacterGameService();
  final _subscriptions = <StreamSubscription<Object?>>[];
  final _alerts = <_AlertSlot, Route<Object?>>{};
  List<int> _availableAvatars = List.generate(
    characterAvatarCount,
    (index) => index + 1,
  );
  bool _saving = false;
  bool _locked = false;
  // Set by the organizer when creating the game; every player pays it.
  final _entryFee = TextEditingController(text: '0');

  @override
  void initState() {
    super.initState();
    _subscriptions.addAll([
      _gameService.gameLocks.listen((_) {
        if (!mounted) return;
        _locked = true;
        _showGameLocked(AppLocalizations.of(context).gameLockedMessage);
      }),
      _gameService.organizerDepartures.listen((_) {
        if (!mounted) return;
        _locked = true;
        _showGameLocked(
          AppLocalizations.of(context).waitingOrganizerLeftMessage,
          organizerLeft: true,
        );
      }),
      _gameService.gameUnlocks.listen((_) => _locked = false),
      _gameService.deletedMaps.listen((mapId) {
        if (mapId == widget.mapId) _showMapDeleted();
      }),
    ]);
    _gameService.watch().catchError((_) {
      if (mounted) _showError(AppLocalizations.of(context).serverJoinError);
    });
    if (widget.roomId case final roomId?) {
      _availableAvatars = const [];
      _subscriptions.add(
        _gameService.availableAvatars.listen((avatars) {
          if (mounted) setState(() => _availableAvatars = avatars);
        }),
      );
      _gameService.prepareJoin(roomId).catchError((_) {
        if (mounted) _showError(AppLocalizations.of(context).serverJoinError);
      });
    }
  }

  @override
  void dispose() {
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _gameService.dispose();
    _entryFee.dispose();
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
      AppLocalizations.of(context).mapDeletedMessage,
    );
    if (mounted) Navigator.of(context).pop();
  }

  // A cancelled game can't be retried: the only way out is back to the list.
  Future<void> _showGameLocked(
    String message, {
    bool organizerLeft = false,
  }) async {
    final l10n = AppLocalizations.of(context);
    final choice = await _alert(
      _AlertSlot.gameLocked,
      message,
      type: PixelAlertType.warning,
      buttons: {
        if (!organizerLeft) l10n.retryButton: _LockedChoice.retry,
        l10n.quitButton: _LockedChoice.quit,
      },
    );
    if (choice == _LockedChoice.quit && mounted) Navigator.of(context).pop();
  }

  bool _isTaken(int avatar) =>
      widget.roomId != null && !_availableAvatars.contains(avatar);

  // The boutique's exclusive avatars only show up for the accounts that
  // bought them.
  bool _canUse(int avatar) =>
      WalletScope.maybeOf(context)?.canUseAvatar(avatar) ?? true;

  List<int> get _selectableAvatars => [
    for (var avatar = 1; avatar <= characterAvatarCount; avatar++)
      if (_canUse(avatar)) avatar,
  ];

  Future<void> _save() async {
    if (!_canSubmit) return;
    if (_locked) {
      _showGameLocked(AppLocalizations.of(context).gameLockedMessage);
      return;
    }

    setState(() => _saving = true);
    try {
      if (widget.inProgress) {
        final outcome = await _gameService.dropIn(
          widget.roomId!,
          draft: _draft,
        );
        final seat = outcome.seat;
        if (seat == null) throw StateError('dropInNeedsCharacter');
        if (!mounted) return;
        Navigator.of(context).pushReplacement(gameInProgressRoute(seat));
        return;
      }
      final session = await _gameService.save(
        draft: _draft,
        mapId: widget.mapId,
        roomId: widget.roomId,
        maxPlayers: widget.maxPlayers,
        gameMode: widget.gameMode,
        access: widget.access,
        entryFee: _isCreating ? _entryFeeValue ?? 0 : 0,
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
            ? _localizedRequestError(error.code)
            : AppLocalizations.of(context).saveCharacterError,
      );
    }
  }

  String _localizedRequestError(GameRequestErrorCode code) =>
      localizedGameRequestError(AppLocalizations.of(context), code);

  // What still keeps Enregistrer disabled, shown next to it (the heavy form's
  // order and wording).
  String? get _missingField {
    final l10n = AppLocalizations.of(context);
    if (_draft.bonus == null || _draft.combat == null) {
      return l10n.chooseAttributesError;
    }
    final avatar = _draft.avatar;
    if (avatar == null || !_canUse(avatar)) return l10n.chooseAvatarError;
    if (_isTaken(avatar)) return l10n.avatarTakenError;
    return _entryFeeError(l10n);
  }

  bool get _isCreating => widget.roomId == null;

  int? get _entryFeeValue {
    final text = _entryFee.text.trim();
    return text.isEmpty ? 0 : int.tryParse(text);
  }

  // The organizer pays the price too, so it cannot go above their balance.
  int get _maxEntryFee => WalletScope.maybeOf(context)?.balance ?? 0;

  String? _entryFeeError(AppLocalizations l10n) {
    if (!_isCreating) return null;
    final entryFee = _entryFeeValue;
    if (entryFee == null || entryFee < 0) return l10n.entryFeeInvalid;
    if (entryFee > _maxEntryFee) return l10n.entryFeeTooHigh;
    return null;
  }

  bool get _canSubmit => _missingField == null;

  void _changeDraft(bool random) {
    setState(() {
      if (random) {
        _draft.randomize(
          availableAvatars: _availableAvatars.where(_canUse).toList(),
        );
      } else {
        _draft.reset();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final palette = AppPalette.of(context);
    return GameSelectionScaffold(
      title: AppLocalizations.of(context).characterFormTitle,
      frostedHeader: true,
      showAccountBadge: true,
      child: DefaultTextStyle(
        style: GoogleFonts.spaceMono(color: palette.onBackground, fontSize: 14),
        child: LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth >= 800;
            final gallery = _panel(palette, _gallery(), decorate: !wide);
            final editor = TutorialTarget(
              spot: TutorialSpot.characterEditor,
              child: _panel(palette, _editor(palette), decorate: !wide),
            );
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

  Widget _panel(AppPalette palette, Widget child, {bool decorate = true}) {
    final content = Padding(padding: const EdgeInsets.all(16), child: child);
    if (!decorate) return SizedBox(width: double.infinity, child: content);

    final radius = BorderRadius.circular(8);
    final panel = Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: palette.glassBase.withValues(alpha: 0.6),
        border: Border.all(color: palette.panelStroke(0.4), width: 2),
        borderRadius: radius,
      ),
      child: content,
    );
    // Clip only the glass, keeping its shadow outside the panel. Wide layouts
    // paint these panels behind the content, so avatars and controls stay sharp.
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: radius,
        boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 20)],
      ),
      child: palette.isOrbital
          ? ClipRRect(
              borderRadius: radius,
              child: BackdropFilter(
                filter: ImageFilter.blur(sigmaX: 10, sigmaY: 10),
                child: panel,
              ),
            )
          : panel,
    );
  }

  Widget _gallery() => Column(
    children: [
      Text(
        AppLocalizations.of(context).chooseYourAvatarTitle,
        style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
      ),
      const SizedBox(height: 20),
      GridView.count(
        crossAxisCount: 3,
        mainAxisSpacing: 20,
        crossAxisSpacing: 20,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        children: _selectableAvatars.map((avatar) {
          final selected = _draft.avatar == avatar;
          final taken =
              widget.roomId != null && !_availableAvatars.contains(avatar);
          return Semantics(
            label: AppLocalizations.of(context)
                .avatarSemanticLabelIndex(avatar),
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
        }).toList(),
      ),
    ],
  );

  Widget _editor(AppPalette palette) {
    final l10n = AppLocalizations.of(context);
    return Column(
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
                      border: Border.all(
                        color: AppPalette.of(context).outline,
                        width: 3,
                      ),
                    ),
                    child: _draft.avatar == null || _isTaken(_draft.avatar!)
                        ? null
                        : Image.asset(
                            'assets/avatars/avatar${_draft.avatar}.webp',
                            fit: BoxFit.cover,
                          ),
                  ),

                  const SizedBox(height: 12),
                  // No name to choose: a player is its account (3.5.1.9).
                  Text.rich(
                    key: const ValueKey('character-playing-as'),
                    TextSpan(
                      text: '${l10n.playingAsLabel} ',
                      style: TextStyle(color: palette.onBackgroundMuted),
                      children: [
                        TextSpan(
                          text: AuthScope.of(context).user?.username ?? '',
                          style: TextStyle(
                            color: palette.onBackground,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ],
                    ),
                    style: GoogleFonts.spaceMono(fontSize: 15),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 16),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                _button(
                  l10n.resetButton,
                  Icons.restart_alt,
                  () => _changeDraft(false),
                  color: const Color(0xFFF72585),
                ),
                const SizedBox(height: 8),
                _button(
                  l10n.randomButton,
                  Icons.casino,
                  () => _changeDraft(true),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: 8),
        LayoutBuilder(
          builder: (context, constraints) {
            final bonus = Column(
              children: [
                Text(l10n.chooseBonusLabel),
                const SizedBox(height: 6),
                _option(
                  l10n.lifeLabel(_draft.life),
                  Icons.favorite,
                  _draft.bonus == AttributeBonus.life,
                  () => setState(() => _draft.bonus = AttributeBonus.life),
                  l10n.lifeDescription,
                ),
                _option(
                  l10n.speedLabel(_draft.speed),
                  Icons.bolt,
                  _draft.bonus == AttributeBonus.speed,
                  () => setState(() => _draft.bonus = AttributeBonus.speed),
                  l10n.speedDescription,
                ),
              ],
            );
            final dice = Column(
              children: [
                Text(l10n.chooseCombatLabel),
                const SizedBox(height: 6),
                _option(
                  l10n.attackLabel(_draft.attackDie),
                  Icons.sports_mma,
                  _draft.combat == CombatBonus.attack,
                  () => setState(() => _draft.combat = CombatBonus.attack),
                  l10n.attackDescription,
                ),
                _option(
                  l10n.defenseLabel(_draft.defenseDie),
                  Icons.shield,
                  _draft.combat == CombatBonus.defense,
                  () => setState(() => _draft.combat = CombatBonus.defense),
                  l10n.defenseDescription,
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
        if (_isCreating) ...[
          const SizedBox(height: 8),
          _entryFeeField(l10n, palette),
        ],
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.end,
          children: [
            if (_missingField case final missing?) ...[
              Flexible(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 2,
                  ),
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
              _saving ? l10n.savingLabel : l10n.saveButton,
              Icons.save,
              _saving || !_canSubmit ? null : _save,
            ),
          ],
        ),
      ],
    );
  }

  Widget _entryFeeField(AppLocalizations l10n, AppPalette palette) => Column(
    children: [
      Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const Icon(Icons.toll, color: Color(0xFFFFD60A)),
          const SizedBox(width: 6),
          Text(
            l10n.entryFeeLabel,
            style: const TextStyle(fontWeight: FontWeight.bold),
          ),
          const SizedBox(width: 12),
          SizedBox(
            width: 100,
            child: TextField(
              key: const ValueKey('entry-fee-field'),
              controller: _entryFee,
              keyboardType: TextInputType.number,
              textAlign: TextAlign.center,
              onChanged: (_) => setState(() {}),
              style: GoogleFonts.spaceMono(color: Colors.black),
              decoration: InputDecoration(
                filled: true,
                fillColor: Colors.white,
                isDense: true,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.zero,
                  borderSide: BorderSide(
                    color: AppPalette.of(context).outline,
                    width: 3,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
      const SizedBox(height: 4),
      Text(
        l10n.entryFeeHint(_maxEntryFee),
        textAlign: TextAlign.center,
        style: TextStyle(color: palette.onBackgroundMuted, fontSize: 12),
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
              backgroundColor: selected
                  ? AppPalette.of(context).primary
                  : Colors.white,
              foregroundColor: AppPalette.of(context).isOrbital && selected
                  ? Colors.white
                  : Colors.black,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              shape: const RoundedRectangleBorder(),
              side: BorderSide(color: AppPalette.of(context).outline, width: 3),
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
    Color? color,
  }) => OutlinedButton.icon(
    onPressed: action,
    icon: Icon(icon),
    label: Text(label),
    style: OutlinedButton.styleFrom(
      foregroundColor: Colors.white,
      backgroundColor: color ?? AppPalette.of(context).action,
      disabledBackgroundColor: (color ?? AppPalette.of(context).action)
          .withValues(alpha: 0.4),
      disabledForegroundColor: Colors.white54,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      shape: const RoundedRectangleBorder(),
      side: BorderSide(color: AppPalette.of(context).outline, width: 3),
      textStyle: GoogleFonts.spaceMono(
        fontWeight: FontWeight.w700,
        fontSize: 15,
      ),
    ),
  );
}
