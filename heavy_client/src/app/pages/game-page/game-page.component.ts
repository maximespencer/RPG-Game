import { CommonModule, NgClass } from '@angular/common';
import { Component, HostListener, inject, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { CharacterInfoComponent } from '@app/components/character-info/character-info.component';
import { CombatComponent } from '@app/components/combat/combat.component';
import { GameBoardComponent } from '@app/components/game-board/game-board.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { PlayerCardComponent } from '@app/components/player-card/player-card.component';
import { TimerComponent } from '@app/components/timer/timer.component';
import { ASCII } from '@app/consts/consts';
import { ChatAnchorDirective } from '@app/directives/chat-anchor/chat-anchor.directive';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { CombatService } from '@app/services/combat/combat.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { GameType } from '@common/enums/game-type.enum';
import { Team } from '@common/enums/team.enum';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { serverMessageKey } from '@app/pipes/server-message.pipe';

@Component({
  selector: 'app-game-page',
  imports: [
    MatIconModule,
    PageHeaderComponent,
    PlayerCardComponent,
    CharacterInfoComponent,
    GameBoardComponent,
    TimerComponent,
    NgClass,
    CombatComponent,
    CommonModule,
    AlertModalComponent,
    MatProgressSpinnerModule,
    TranslatePipe,
    ChatAnchorDirective
  ],
  templateUrl: './game-page.component.html',
  styleUrl: './game-page.component.scss'
})
export class GamePageComponent implements OnInit, OnDestroy {
  protected gameType = GameType;
  protected alertType = AlertType;

  protected gameOverWinner: string | null = null;
  protected message: string | null = null;
  protected gameOverMessage: string | null = null;
  // A defeat is shown in red, a victory in green.
  protected gameOverIsVictory = true;

  private subscriptions: Subscription = new Subscription();
  protected players: Player[] | null = [];
  protected teams: TeamInfo[] = [];
  protected currentGameMode: GameType | null = null;

  protected team = Team;

  protected debugMode: boolean = false;

  protected isSpectatingCombat: boolean = false;
  protected combatPlayers: { attacker: string | null; defender: string | null } | null = null;
  private readonly combatService = inject(CombatService);
  private readonly router = inject(Router);
  private readonly gameCoordinator = inject(GameCoordinatorService);
  private readonly flagTransfer = inject(FlagTransferService);
  private readonly walletStore = inject(WalletStoreService);
  private readonly translate = inject(TranslateService);

  async ngOnInit(): Promise<void> {
    history.pushState(null, '', window.location.href);

    this.gameCoordinator.initEventListeners();
    this.setupCombatListeners();
    this.setupSubscriptions();
    this.flagTransfer.initListeners(this.subscriptions);
    this.players = this.gameCoordinator.players;
    this.teams = this.gameCoordinator.teams;
    this.currentGameMode = this.gameCoordinator.gameMode;
  }

  ngOnDestroy() {
    this.subscriptions.unsubscribe();
    this.gameCoordinator.cleanupGame();
    this.combatService.reset();
  }

  @HostListener('window:beforeunload')
  handleUnload(): void {
    this.abandonGame();
  }
  protected get pendingTransfer() { return this.flagTransfer.pendingTransfer; }
  // In a drop-in/drop-out game, leaving is not for good: the player may come back while a seat is free.
  protected get abandonConfirmation(): string {
    return this.gameCoordinator.isDropInDropOut ? 'game.abandonConfirmationDropIn' : 'game.abandonConfirmation';
  }
  protected get flagTransferRequestMessage() { return this.flagTransfer.flagTransferRequestMessage; }
  protected get refuseFlagTransferMessage() { return this.flagTransfer.refuseMessage; }
  protected get isWaiting() { return this.gameCoordinator.isWaiting; }
  protected get timerLabel(): string {
    return this.gameCoordinator.turnPhase === TurnPhase.Transition ? 'game.nextTurn' : 'game.time';
  }

  protected getTeamColor(player: Player): Team | null {
    return this.flagTransfer.getTeamColor(this.teams, player);
  }

  protected handleFlagTransferAction(action: string) {
    if (action === 'accept') this.acceptFlagRequest();
    else if (action === 'reject') this.refuseFlagRequest();
  }

  protected endTurn() {
    this.gameCoordinator.stopTurn();
  }

  // A game cut short sends its players home instead of to the stats: what it paid is told here.
  protected get terminationMessage(): string | null {
    if (!this.message) return null;
    // The server's sentence, in the user's language (3.8.1.6).
    const message = this.translate.instant(serverMessageKey(this.message));
    const reward = this.walletStore.rewardFor(this.gameCoordinator.roomId);
    if (!reward) return message;
    const rewardKey = reward.isWinner ? 'wallet.victoryReward' : 'wallet.consolationReward';
    return `${message} ${this.translate.instant(rewardKey, { amount: reward.amount })}`;
  }

  protected onGameOver(event: { winner: string }) {
    const myName = this.getPlayerName(this.gameCoordinator.myPlayer);
    const winnerName = event.winner;

    this.gameOverIsVictory = myName === winnerName;
    if (myName === winnerName) {
      this.gameOverMessage = this.translate.instant('game.victorySelf');
    } else {
      this.gameOverMessage = this.translate.instant('game.victoryOther', { winner: winnerName });
    }

    this.gameOverWinner = winnerName;
  }

  protected clearRefuseMessage() {
    this.flagTransfer.clearRefuseMessage();
  }

  protected goToStats(): void {
    this.gameOverMessage = null;
    this.router.navigate([`/stats/${this.gameCoordinator.roomId}`]);
  }

  protected goToHome() {
    sessionStorage.removeItem(SessionStorageKeys.PlayerName);
    sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
    this.message = null;
    this.router.navigate([`/`]);
  }

  protected abandonGame(): void {
    this.gameCoordinator.abandonGame();
  }

  @HostListener('window:popstate', ['$event'])
  handleBrowserBack(event: PopStateEvent) {
    event.preventDefault();
    this.abandonGame();
    this.router.navigate(['/']);
  }

  protected createCustomMessage(): string {

    const {
      nextPlayer,
      myPlayer,
      currPlayer,
      isDebugMode,
      turnPhase,
      isMyTurn
    } = this.gameCoordinator;

    const myName = this.getPlayerName(myPlayer);
    const nextName = this.getPlayerName(nextPlayer);
    const currName = this.getPlayerName(currPlayer);
    const isNextMe = nextName === myName;

    if (this.gameOverWinner) {
      return this.gameOverWinner === myName
        ? this.translate.instant('game.wonTitleSelf')
        : this.translate.instant('game.wonTitleOther', { winner: this.gameOverWinner });
    }

    const debugPrefix = isDebugMode ? `${this.translate.instant('game.debug')} ` : '';

    if (this.isSpectatingCombat && this.combatPlayers) {
      return `${debugPrefix}${this.translate.instant('game.combatInProgress')}`;
    }

    switch (turnPhase) {
      case TurnPhase.Transition:
        return `${debugPrefix}${isNextMe
          ? this.translate.instant('game.youAreNext')
          : this.translate.instant('game.nextPlayer', { player: nextName })}`;

      case TurnPhase.Turn:
        return `${debugPrefix}${isMyTurn
          ? this.translate.instant('game.yourTurn')
          : this.translate.instant('game.playerTurn', { player: currName })}`;

      default:
        return `${debugPrefix}${this.translate.instant('game.inProgress')}`;
    }
  }

  protected toggleActionMode(): void {
    if (this.gameCoordinator.isActionMode) {
      this.gameCoordinator.disableActionMode();
    }
    else {
      this.gameCoordinator.activateActionMode();
    }
  }

  // ==== HELPERS FOR HTML TEMPLATE ==== //

  // Players still in the game first, those who left below; each group keeps its turn order.
  protected get orderedPlayers(): Player[] {
    const players = this.players ?? [];
    return [...players.filter(player => player.isActive), ...players.filter(player => !player.isActive)];
  }

  protected isCurrentPlayer(player: Player): boolean {
    return player.playerId === this.gameCoordinator.currPlayer?.playerId;
  }

  protected isMyPlayer(player: Player): boolean {
    return player.playerId === this.gameCoordinator.myPlayer.playerId;
  }

  protected isMyTurn(): boolean {
    return this.gameCoordinator.isMyTurn;
  }

  protected get myPlayer(): Player {
    return this.gameCoordinator.myPlayer;
  }

  protected isActionAllowed(): boolean {
    return this.gameCoordinator.nActionsRemaining > 0;
  }

  protected getPlayerWins(player: Player): number {
    return player.nWins;
  }

  protected getTeamClass(index: number): string {
    const classes = ['team-a', 'team-b'];
    return classes[index] || 'team-default';
  }

  protected getTeamLetter(index: number): string {
    return String.fromCharCode(ASCII + index);
  }

  protected getBoardSize(): string {
    const size = this.gameCoordinator.boardSize;
    return `${size}X${size}`;
  }

  protected isActionMode(): boolean {
    return this.gameCoordinator.isActionMode;
  }

  protected refuseFlagRequest() {
    this.flagTransfer.refuse();
  }

  protected acceptFlagRequest() {
    this.flagTransfer.accept();
  }

  // ==== SUBSCRIPTIONS ==== //

  private setupSubscriptions(): void {
    this.subscriptions.add(
      this.gameCoordinator.gameAbandoned$.subscribe(() => {
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
        this.router.navigate(['/']);
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.gameTerminated$.subscribe((message) => {
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
        sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
        this.message = message;
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.ctfGameOver$.subscribe(({ message, winner, isVictory }) => {
        this.gameOverIsVictory = isVictory;
        this.gameOverMessage = message;
        this.gameOverWinner = winner;
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.players$.subscribe(players => {
        this.players = players;
      })
    );

    this.subscriptions.add(
      this.gameCoordinator.teams$.subscribe(teams => {
        this.teams = teams;
      })
    );

  }

  private setupCombatListeners(): void {
    this.subscriptions.add(
      this.combatService.combatState$.subscribe((combat) => {
        if (!combat) {
          this.isSpectatingCombat = false;
          this.combatPlayers = null;
          return;
        }

        const myName = this.getPlayerName(this.gameCoordinator.myPlayer);
        const attacker = this.getPlayerName(combat.attacker.player);
        const defender = this.getPlayerName(combat.defender.player);

        this.combatPlayers = { attacker, defender };
        this.isSpectatingCombat = (myName !== attacker && myName !== defender);
      })
    );
  }

  private getPlayerName(player?: Player | null): string {
    return player?.character.characterName ?? '';
  }
}
