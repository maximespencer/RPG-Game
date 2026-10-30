import 'dart:async';

import 'package:flutter/material.dart';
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
  String? _alertMessage;
  bool _droppingIn = false;

  @override
  void initState() {
    super.initState();
    _subscription = _service.games.listen(
      (games) {
        if (!mounted) return;
        setState(() {
          _games = games;
          _alertMessage = games.isEmpty
              ? AppLocalizations.of(context).noGamesAvailable
              : null;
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
      alertMessage: _alertMessage,
      child: AvailableGamesList(games: _games, onJoin: _join),
    );
  }

  Future<void> _join(AvailableGame game) async {
    if (game.hasStarted) return _dropIn(game);
    if (await _acceptEntryFee(game)) _openCharacterForm(game);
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
        mainAxisExtent: 550,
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
    return Container(
      decoration: BoxDecoration(
        color: AppTheme.midBlue,
        border: Border.all(color: Colors.black, width: 3),
        boxShadow: const [
          BoxShadow(color: AppTheme.white, offset: Offset(9, 9)),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onJoin,
          child: Column(
            children: [
              _GameHeader(game: game),
              _GameMapPreview(image: game.mapImage),
              Expanded(child: _GameBody(game: game)),
              _GameMode(mode: game.mode),
              if (game.isDropInDropOut) const _DropInBadge(),
              if (game.isFriendsOnly) const _FriendsOnlyBadge(),
              if (game.entryFee > 0) _EntryFeeBadge(entryFee: game.entryFee),
              _GameFooter(onJoin: onJoin),
            ],
          ),
        ),
      ),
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
      decoration: const BoxDecoration(
        color: AppTheme.darkBlue,
        border: Border(bottom: BorderSide(color: Colors.black, width: 3)),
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
      decoration: const BoxDecoration(
        color: AppTheme.darkBlue,
        border: Border(bottom: BorderSide(color: Colors.black, width: 3)),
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

class _GameBody extends StatelessWidget {
  const _GameBody({required this.game});

  final AvailableGame game;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: AppTheme.white,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              AppLocalizations.of(context)
                  .playersCountLabel(game.playerCount, game.maxPlayers),
              style: GoogleFonts.spaceMono(
                color: Colors.black,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final image in game.avatarImages)
                  _PlayerAvatar(image: image),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _PlayerAvatar extends StatelessWidget {
  const _PlayerAvatar({required this.image});

  final String image;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 50,
      height: 50,
      decoration: BoxDecoration(
        border: Border.all(color: Colors.black, width: 3),
        borderRadius: BorderRadius.circular(6),
      ),
      clipBehavior: Clip.antiAlias,
      child: Image.asset(
        image,
        fit: BoxFit.cover,
        errorBuilder: (_, error, stackTrace) =>
            const Icon(Icons.person, color: Colors.black),
      ),
    );
  }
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
      decoration: const BoxDecoration(
        color: AppTheme.midBlue,
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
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
      decoration: const BoxDecoration(
        color: AppTheme.purple,
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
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
      decoration: const BoxDecoration(
        color: AppTheme.purple,
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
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
      decoration: const BoxDecoration(
        color: Color(0xFFFFD60A),
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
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

class _GameFooter extends StatelessWidget {
  const _GameFooter({required this.onJoin});

  final VoidCallback onJoin;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      height: 55,
      alignment: Alignment.center,
      decoration: const BoxDecoration(
        color: AppTheme.darkBlue,
        border: Border(top: BorderSide(color: Colors.black, width: 3)),
      ),
      child: OutlinedButton(
        onPressed: onJoin,
        style: OutlinedButton.styleFrom(
          foregroundColor: AppTheme.white,
          backgroundColor: AppTheme.purple,
          side: const BorderSide(color: Colors.black, width: 3),
          shape: const RoundedRectangleBorder(),
        ),
        child: Text(
          AppLocalizations.of(context).joinButton,
          style: GoogleFonts.spaceMono(),
        ),
      ),
    );
  }
}
