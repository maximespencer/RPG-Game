import 'dart:async';

import 'package:flutter/material.dart';

import '../../shared/theme/app_palette.dart';

import 'package:google_fonts/google_fonts.dart';

import '../../l10n/generated/app_localizations.dart';
import '../../shared/game_mode_label.dart';
import '../../shared/theme/app_theme.dart';
import '../../shared/widgets/game_selection_scaffold.dart';
import '../../shared/widgets/map_preview_image.dart';
import '../../shared/widgets/pixel_dialog.dart';
import '../character/character_form_page.dart';
import '../character/character_game_service.dart';
import '../game/game_in_progress_route.dart';
import '../wallet/wallet_scope.dart';
import 'data/available_game.dart';
import 'data/available_games_service.dart';

class JoinGamePage extends StatefulWidget {
  const JoinGamePage({this.gamesService, this.gameService, super.key});

  final AvailableGamesService? gamesService;
  final CharacterGameService? gameService;

  @override
  State<JoinGamePage> createState() => _JoinGamePageState();
}

class _JoinGamePageState extends State<JoinGamePage> {
  late final _service = widget.gamesService ?? AvailableGamesService();
  // Only made on a first drop-in.
  CharacterGameService? _ownGameService;
  StreamSubscription<List<AvailableGame>>? _subscription;
  List<AvailableGame> _games = [];
  // The empty-list message waits for the first answer, so it does not flash
  // while loading.
  bool _hasLoadedGames = false;
  String? _alertMessage;
  bool _droppingIn = false;
  bool _checkingEntry = false;

  @override
  void initState() {
    super.initState();
    _subscription = _service.games.listen(
      (games) {
        if (!mounted) return;
        setState(() {
          _games = games;
          _hasLoadedGames = true;
          _alertMessage = null;
        });
      },
      onError: (Object error) {
        if (mounted) {
          setState(
            () => _alertMessage = AppLocalizations.of(context).gamesFetchError,
          );
        }
      },
    );
    _service.connect();
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _service.dispose();
    _ownGameService?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GameSelectionScaffold(
      title: AppLocalizations.of(context).joinTitle,
      showAccountBadge: true,
      alertMessage: _alertMessage,
      child: _hasLoadedGames && _games.isEmpty
          ? const _NoGamesMessage()
          : AvailableGamesList(games: _games, onJoin: _join),
    );
  }

  Future<void> _join(AvailableGame game) async {
    if (game.isFull || _checkingEntry || _droppingIn) return;
    _checkingEntry = true;
    try {
      final gameService =
          widget.gameService ?? (_ownGameService ??= CharacterGameService());
      await gameService.checkEntry(game.roomId);
      if (!mounted) return;
      if (game.hasStarted) {
        await _dropIn(game);
      } else if (await _acceptEntryFee(game) && mounted) {
        _openCharacterForm(game);
      }
    } on GameRequestException catch (error) {
      if (mounted && error.code != GameRequestErrorCode.entryCancelled) {
        await showPixelError(
          context,
          message: localizedGameRequestError(
            AppLocalizations.of(context),
            error.code,
          ),
        );
      }
    } catch (_) {
      if (mounted) {
        await showPixelError(
          context,
          message: AppLocalizations.of(context).serverJoinError,
        );
      }
    } finally {
      _checkingEntry = false;
    }
  }

  /// Shows the price before anything is paid: the server debits it once the
  /// character is sent. Free games go straight through.
  Future<bool> _acceptEntryFee(AvailableGame game) async {
    if (game.entryFee <= 0) return true;
    final l10n = AppLocalizations.of(context);
    final balance = WalletScope.maybeOf(context)?.balance;
    if (balance != null && balance < game.entryFee) {
      await showPixelError(context, message: l10n.entryFeeInsufficientFunds);
      return false;
    }
    return mounted &&
        await showPixelConfirmation(
          context,
          message: l10n.entryFeeConfirm(game.entryFee),
        );
  }

  void _openCharacterForm(AvailableGame game, {bool inProgress = false}) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => CharacterFormPage(
          roomId: game.roomId,
          maxPlayers: game.maxPlayers,
          gameMode: game.mode,
          inProgress: inProgress,
        ),
      ),
    );
  }

  // Like the heavy join page: asked without a character first, so someone
  // coming back is seated as they were and anyone else makes one.
  Future<void> _dropIn(AvailableGame game) async {
    if (_droppingIn) return;
    _droppingIn = true;
    try {
      final gameService =
          widget.gameService ?? (_ownGameService ??= CharacterGameService());
      final outcome = await gameService.dropIn(game.roomId);
      if (!mounted) return;
      final seat = outcome.seat;
      if (seat == null) {
        if (await _acceptEntryFee(game) && mounted) {
          _openCharacterForm(game, inProgress: true);
        }
      } else {
        Navigator.of(context).push(gameInProgressRoute(seat));
      }
    } catch (error) {
      if (!mounted) return;
      final l10n = AppLocalizations.of(context);
      showPixelError(
        context,
        message: error is GameRequestException
            ? localizedGameRequestError(l10n, error.code)
            : l10n.serverJoinError,
      );
    } finally {
      _droppingIn = false;
    }
  }
}

class AvailableGamesList extends StatelessWidget {
  const AvailableGamesList({required this.games, this.onJoin, super.key});

  final List<AvailableGame> games;
  final ValueChanged<AvailableGame>? onJoin;

  @override
  Widget build(BuildContext context) {
    return GridView.builder(
      padding: const EdgeInsets.all(20),
      gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
        maxCrossAxisExtent: 330,
        // Room for the map, the seats and all three badges at once.
        mainAxisExtent: 597,
        crossAxisSpacing: 25,
        mainAxisSpacing: 25,
      ),
      itemCount: games.length,
      itemBuilder: (context, index) {
        final game = games[index];
        return _GameCard(game: game, onJoin: () => onJoin?.call(game));
      },
    );
  }
}

class _GameCard extends StatelessWidget {
  const _GameCard({required this.game, required this.onJoin});

  final AvailableGame game;
  final VoidCallback onJoin;

  @override
  Widget build(BuildContext context) {
    final card = Container(
      decoration: BoxDecoration(
        color: AppPalette.of(context).isOrbital
            ? AppPalette.of(context).surface
            : AppPalette.of(context).primary,
        border: Border.all(color: AppPalette.of(context).outline, width: 3),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : AppTheme.white,
            offset: Offset(9, 9),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          // A full game cannot be joined (3.5.1.5).
          onTap: game.isFull ? null : onJoin,
          child: Column(
            children: [
              _GameHeader(game: game),
              _GameMapPreview(image: game.mapImage),
              Expanded(child: _GameBody(game: game)),
              _GameMode(mode: game.mode),
              if (game.isDropInDropOut) const _DropInBadge(),
              if (game.isFriendsOnly) const _FriendsOnlyBadge(),
              if (game.entryFee > 0) _EntryFeeBadge(entryFee: game.entryFee),
              _GameFooter(onJoin: onJoin, isFull: game.isFull),
            ],
          ),
        ),
      ),
    );
    if (!game.isFull) return card;
    // A full game is darkened, not see-through: still there to see, nothing
    // to do with it.
    return Stack(
      children: [
        card,
        Positioned.fill(
          child: IgnorePointer(
            child: ColoredBox(
              key: const ValueKey('game-full-shade'),
              color: Colors.black.withValues(alpha: 0.45),
            ),
          ),
        ),
      ],
    );
  }
}

class _GameHeader extends StatelessWidget {
  const _GameHeader({required this.game});

  final AvailableGame game;

  @override
  Widget build(BuildContext context) {
    // A minimum, not a fixed height: the two Space Mono lines are ~49 px, more
    // than the 47 px a fixed 50 px left inside the 3 px border.
    return Container(
      constraints: const BoxConstraints(minHeight: 50),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        color: AppPalette.of(context).actionStrong,
        border: Border(
          bottom: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                game.organizer,
                style: GoogleFonts.spaceMono(
                  color: AppTheme.white,
                  fontSize: 20,
                  fontWeight: FontWeight.w900,
                ),
              ),
              Text(
                AppLocalizations.of(context).organizerLabel,
                style: GoogleFonts.spaceMono(
                  color: AppTheme.textMuted,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          Text(
            '${game.boardSize}X${game.boardSize}',
            style: GoogleFonts.spaceMono(
              color: AppTheme.white,
              fontWeight: FontWeight.w900,
            ),
          ),
        ],
      ),
    );
  }
}

/// The map being played (SRS 3.5.1.3). Keeps its height without an image, so
/// every card lines up.
class _GameMapPreview extends StatelessWidget {
  const _GameMapPreview({required this.image});

  final String? image;

  @override
  Widget build(BuildContext context) {
    final image = this.image;
    return Container(
      key: const ValueKey('game-map-preview'),
      height: 200,
      width: double.infinity,
      decoration: BoxDecoration(
        color: AppPalette.of(context).actionStrong,
        border: Border(
          bottom: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: image == null
          ? null
          : Semantics(
              label: AppLocalizations.of(context).joinMapPreviewLabel,
              image: true,
              // The whole map, not a crop of it.
              child: MapPreviewImage(image: image, fit: BoxFit.contain),
            ),
    );
  }
}

/// "En attente" or "En cours" (SRS 3.5.1.4): a game in progress is pink, as
/// one only joins it in Drop-in.
class _GameStatus extends StatelessWidget {
  const _GameStatus({required this.hasStarted});

  final bool hasStarted;

  static const _inProgress = Color(0xFFF72585);

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final background = hasStarted ? _inProgress : AppTheme.accentCool;
    final foreground = hasStarted ? AppTheme.white : Colors.black;
    return Container(
      key: const ValueKey('game-status'),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: background,
        border: Border.all(color: AppPalette.of(context).outline, width: 2),
        boxShadow: [
          BoxShadow(
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).shadow
                : Colors.black,
            offset: Offset(2, 2),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(
              color: foreground,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 6),
          Text(
            (hasStarted ? l10n.joinStatusInProgress : l10n.joinStatusWaiting)
                .toUpperCase(),
            style: GoogleFonts.spaceMono(
              color: foreground,
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: 1,
            ),
          ),
        ],
      ),
    );
  }
}

/// Who is in the game and how many seats are left: a count, a fill bar and one
/// slot per seat. A taken seat shows the player's character on its own; a free
/// one is a dashed outline.
class _GameBody extends StatelessWidget {
  const _GameBody({required this.game});

  final AvailableGame game;

  static const _slotSize = 52.0;
  // A name gets its whole column, wider than the slot above it.
  static const _columnWidth = 72.0;
  static const _slotGap = 6.0;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final filled = game.playerCount.clamp(0, game.maxPlayers);
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 14, 12, 14),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              _GameStatus(hasStarted: game.hasStarted),
              const SizedBox(width: 8),
              // Shrinks rather than overflow when the status is long
              // ("IN PROGRESS").
              Expanded(
                child: FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerRight,
                  child: Row(
                    children: [
                      Text(
                        l10n.joinPlayersLabel.toUpperCase(),
                        style: GoogleFonts.spaceMono(
                          color: AppPalette.of(context).isOrbital
                              ? AppPalette.of(context).onBackgroundMuted
                              : AppTheme.lightBlue,
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.5,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        '${game.playerCount} / ${game.maxPlayers}',
                        key: const ValueKey('game-player-count'),
                        style: GoogleFonts.spaceMono(
                          color: AppPalette.of(context).isOrbital
                              ? AppPalette.of(context).onBackground
                              : AppTheme.white,
                          fontSize: 18,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          _SeatBar(filled: filled, total: game.maxPlayers),
          const SizedBox(height: 14),
          LayoutBuilder(
            builder: (context, constraints) {
              // Up to 6 seats (20x20 maps) on one row: columns shrink to fit.
              final seats = game.maxPlayers;
              final column = seats == 0
                  ? _columnWidth
                  : ((constraints.maxWidth - _slotGap * (seats - 1)) / seats)
                        .clamp(0.0, _columnWidth);
              final slot = column.clamp(0.0, _slotSize);
              return Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var seat = 0; seat < seats; seat++) ...[
                    if (seat > 0) const SizedBox(width: _slotGap),
                    SizedBox(
                      width: column,
                      child: _Seat(
                        size: slot,
                        avatar: seat < game.avatarImages.length
                            ? game.avatarImages[seat]
                            : null,
                        name: seat < game.playerNames.length
                            ? game.playerNames[seat]
                            : null,
                        freeSeatLabel: l10n.joinFreeSeatLabel,
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _SeatBar extends StatelessWidget {
  const _SeatBar({required this.filled, required this.total});

  final int filled;
  final int total;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 12,
      decoration: BoxDecoration(
        color: AppPalette.of(context).actionStrong,
        border: Border.all(color: AppPalette.of(context).outline, width: 2),
      ),
      child: FractionallySizedBox(
        alignment: Alignment.centerLeft,
        widthFactor: total == 0 ? 0 : filled / total,
        child: const ColoredBox(color: AppTheme.accent),
      ),
    );
  }
}

/// One seat: the player's character and name, or a free slot. A free seat
/// keeps an empty name line so every slot stays on the same row.
class _Seat extends StatelessWidget {
  const _Seat({
    required this.size,
    required this.avatar,
    required this.name,
    required this.freeSeatLabel,
  });

  final double size;
  final String? avatar;
  final String? name;
  final String freeSeatLabel;

  static const _nameLineHeight = 13.0;

  @override
  Widget build(BuildContext context) {
    final avatar = this.avatar;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox.square(
          dimension: size,
          child: avatar == null
              ? _FreeSeat(label: freeSeatLabel)
              : _PlayerAvatar(image: avatar),
        ),
        const SizedBox(height: 4),
        // One line: a name too long for its column ends in "…". The line is
        // kept for a free seat too, so every slot stays on the same row.
        SizedBox(
          height: _nameLineHeight,
          width: double.infinity,
          child: Text(
            name ?? '',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: GoogleFonts.spaceMono(
              color: AppPalette.of(context).isOrbital
                  ? AppPalette.of(context).onBackground
                  : AppTheme.white,
              fontSize: 10,
              height: _nameLineHeight / 10,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    );
  }
}

/// A taken seat: the character alone, no frame around it.
class _PlayerAvatar extends StatelessWidget {
  const _PlayerAvatar({required this.image});

  final String image;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      image,
      fit: BoxFit.contain,
      // Pixel art: sharp edges at any size.
      filterQuality: FilterQuality.none,
      errorBuilder: (_, error, stackTrace) =>
          const Icon(Icons.person, color: AppTheme.white),
    );
  }
}

class _FreeSeat extends StatelessWidget {
  const _FreeSeat({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: label,
      child: CustomPaint(
        key: const ValueKey('game-free-seat'),
        painter: _DashedBorderPainter(
          color: AppPalette.of(context).isOrbital
              ? AppPalette.of(context).onBackgroundMuted
              : AppTheme.lightBlue,
        ),
        child: Center(
          child: Icon(
            Icons.add,
            color: AppPalette.of(context).isOrbital
                ? AppPalette.of(context).onBackgroundMuted
                : AppTheme.lightBlue.withValues(alpha: 0.7),
          ),
        ),
      ),
    );
  }
}

class _DashedBorderPainter extends CustomPainter {
  const _DashedBorderPainter({required this.color});

  final Color color;

  static const _dash = 6.0;
  static const _gap = 4.0;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color.withValues(alpha: 0.7)
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;
    final outline = Path()
      ..addRRect(
        RRect.fromRectAndRadius(
          (Offset.zero & size).deflate(1),
          const Radius.circular(6),
        ),
      );
    for (final metric in outline.computeMetrics()) {
      for (var at = 0.0; at < metric.length; at += _dash + _gap) {
        canvas.drawPath(metric.extractPath(at, at + _dash), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorderPainter oldDelegate) =>
      oldDelegate.color != color;
}

class _GameMode extends StatelessWidget {
  const _GameMode({required this.mode});

  final String mode;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      height: 38,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppPalette.of(context).isOrbital
            ? AppPalette.of(context).surface
            : AppPalette.of(context).primary,
        border: Border(
          top: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: Text(
        gameModeLabel(context, mode).toUpperCase(),
        style: GoogleFonts.spaceMono(
          color: AppTheme.textMuted,
          fontSize: 20,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }
}

class _DropInBadge extends StatelessWidget {
  const _DropInBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const ValueKey('drop-in-badge'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 4),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppPalette.of(context).action,
        border: Border(
          top: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: Text(
        AppLocalizations.of(context).dropInDropOutLabel,
        style: GoogleFonts.spaceMono(
          color: Colors.white,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}

class _FriendsOnlyBadge extends StatelessWidget {
  const _FriendsOnlyBadge();

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const ValueKey('friends-only-badge'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 4),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: AppPalette.of(context).action,
        border: Border(
          top: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: Text(
        AppLocalizations.of(context).gameAccessFriendsOnly,
        style: GoogleFonts.spaceMono(
          color: Colors.white,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}

class _EntryFeeBadge extends StatelessWidget {
  const _EntryFeeBadge({required this.entryFee});

  final int entryFee;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const ValueKey('entry-fee-badge'),
      width: double.infinity,
      padding: const EdgeInsets.symmetric(vertical: 4),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: Color(0xFFFFD60A),
        border: Border(
          top: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: Text(
        AppLocalizations.of(context).entryFeeBadge(entryFee),
        style: GoogleFonts.spaceMono(
          color: Colors.black,
          fontWeight: FontWeight.bold,
        ),
      ),
    );
  }
}

/// The join bar says whether the game is open or full (SRS 3.5.1.5): an open
/// game shows "Ouverte" beside its join button, a full one a locked bar in its
/// place.
class _GameFooter extends StatelessWidget {
  const _GameFooter({required this.onJoin, required this.isFull});

  final VoidCallback onJoin;
  final bool isFull;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Container(
      width: double.infinity,
      height: 55,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: AppPalette.of(context).actionStrong,
        border: Border(
          top: BorderSide(color: AppPalette.of(context).outline, width: 3),
        ),
      ),
      child: isFull
          ? Row(
              key: const ValueKey('game-full'),
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.lock, color: AppTheme.textMuted, size: 20),
                const SizedBox(width: 8),
                Text(
                  l10n.joinFullLabel.toUpperCase(),
                  style: GoogleFonts.spaceMono(
                    color: AppTheme.textMuted,
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 3,
                  ),
                ),
              ],
            )
          : Row(
              key: const ValueKey('game-open'),
              children: [
                Text(
                  l10n.joinOpenLabel.toUpperCase(),
                  style: GoogleFonts.spaceMono(
                    color: AppTheme.accentCool,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 1.5,
                  ),
                ),
                const Spacer(),
                OutlinedButton(
                  onPressed: onJoin,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppTheme.white,
                    backgroundColor: AppPalette.of(context).action,
                    side: BorderSide(
                      color: AppPalette.of(context).outline,
                      width: 3,
                    ),
                    shape: const RoundedRectangleBorder(),
                  ),
                  child: Text(l10n.joinButton, style: GoogleFonts.spaceMono()),
                ),
              ],
            ),
    );
  }
}

/// Shown in place of the list while no game is open (no popup: it stays until
/// a game appears).
class _NoGamesMessage extends StatelessWidget {
  const _NoGamesMessage();

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final color = AppPalette.of(context).onBackground;
    return Center(
      key: const ValueKey('no-games-message'),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.search_off, size: 64, color: color),
              const SizedBox(height: 12),
              Text(
                l10n.noGamesAvailable,
                textAlign: TextAlign.center,
                style: GoogleFonts.pressStart2p(
                  color: color,
                  fontSize: 24,
                  height: 1.4,
                  shadows: const [
                    Shadow(offset: Offset(2, 2)),
                    Shadow(offset: Offset(-2, -2)),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Text(
                l10n.noGamesHint,
                textAlign: TextAlign.center,
                style: GoogleFonts.spaceMono(
                  color: color,
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  height: 1.5,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
