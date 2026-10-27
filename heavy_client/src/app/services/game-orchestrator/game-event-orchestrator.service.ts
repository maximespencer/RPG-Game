import { inject, Injectable } from '@angular/core';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { ActionService } from '@app/services/game-actions/action.service';
import { GameSocketService } from '@app/services/game-sockets/game-socket.service';
import { GameStateFacadeService as GameFacade } from '@app/services/game-state-facade/game-state-facade.service';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { PlayerMovesService } from '@app/services/player-moves/player-moves.service';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { getTeamOfPlayer } from '@app/utils/team.utils';
import { ObjectType } from '@common/enums/object-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { SanctuaryData } from '@common/interfaces/sanctuary-data.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, Subscription } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
/**
 * Centralizes game socket event handling
 * Subscribes and emits socket events
 */
export class GameEventOrchestratorService {

  private subscriptions = new Subscription();


  private readonly gameAbandonedSubject = new Subject<void>();
  private readonly gameTerminatedSubject = new Subject<string>();
  private readonly playerMovedSubject = new Subject<void>();
  private readonly doorToggledSubject = new Subject<void>();
  private readonly turnStartedSubject = new Subject<void>();
  private readonly ctfGameOverSubject = new Subject<string>();

  readonly gameAbandoned$ = this.gameAbandonedSubject.asObservable();
  readonly gameTerminated$ = this.gameTerminatedSubject.asObservable();
  readonly playerMoved$ = this.playerMovedSubject.asObservable();
  readonly doorToggled$ = this.doorToggledSubject.asObservable();
  readonly turnStarted$ = this.turnStartedSubject.asObservable();
  readonly ctfGameOver$ = this.ctfGameOverSubject.asObservable();
  readonly sanctuaryStates$ = new BehaviorSubject<Record<string, SanctuaryData>>({});

  private readonly gameFacade = inject(GameFacade);
  private readonly turnSocket = inject(TurnSocketService);
  private readonly gameSocket = inject(GameSocketService);
  private readonly movementSocket = inject(MovementSocketService);
  private readonly actionSocket = inject(ActionSocketService);
  private readonly playerMovesService = inject(PlayerMovesService);
  private readonly actionService = inject(ActionService);
  private readonly translate = inject(TranslateService);

  // ===== EVENT SUBCRIPTION HANDLING ===== //

  initializeListeners(): void {
    this.unsubscribeEvents();

    this.subscriptions = new Subscription;

    this.setupTurnListeners();
    this.setupGameListeners();
    this.setupMovementListeners();
    this.setupActionListeners();
    this.setupCtfListeners();
  }

  unsubscribeEvents(): void {
    this.subscriptions.unsubscribe();
  }

  // ==== EVENT EMISSIONS ==== //

  /**
   * Ends the current turn and send end turn event
   */
  endTurn(): void {
    this.gameFacade.endTurn();
    this.turnSocket.endTurn(this.gameFacade.roomId);
  }

  abandonGame(): void {
    this.gameSocket.emitAbandonGame(this.gameFacade.roomId);
  }

  resetActionService() {
    this.actionService.reset();
    this.sanctuaryStates$.next({});
  }
  /**
   * Toggle debug mode
   */
  toggleDebugMode(): void {
    const newState = this.gameFacade.toggleDebugMode();
    this.gameSocket.emitDebugMode(this.gameFacade.roomId, newState);
  }
  hasUsedSameTypeSanctuary(sanctuaryType: ObjectType): boolean {
    return this.actionService.hasUsedSameTypeSanctuary(
      this.sanctuaryStates$.value,
      this.gameFacade.myPlayer,
      this.gameFacade.currentBoard,
      sanctuaryType);
  }

  sanctuaryAction(mode: string): void {
    const position = this.actionService.sanctuaryPosition;
    if (!position) return;
    this.actionSocket.sendInteraction(this.gameFacade.roomId, position, mode as SanctuaryMode);
  }
  // ==== SOCKET EVENT LISTENERS ==== //

  private setupTurnListeners(): void {

    this.subscriptions.add(
      this.turnSocket.onNextTurnCountdown().subscribe((payload) => {
        this.gameFacade.setNextTurn(payload.nextPlayer);
      })
    );

    this.subscriptions.add(
      this.turnSocket.onStartTurn().subscribe(() => {
        this.gameFacade.startTurn();
        if (this.gameFacade.isMyTurn) {
          this.requestInteractionState();
          this.movementSocket.requestMovementState(this.gameFacade.roomId);
        }
        this.turnStartedSubject.next();
      })
    );

    this.subscriptions.add(
      this.turnSocket.onTimerEnd().subscribe(() => {
        if (this.gameFacade.isMyTurn) {
          this.endTurn();
        }
      })
    );

    this.subscriptions.add(
      this.actionSocket.onSanctuaryUpdate().subscribe((newStates: Record<string, SanctuaryData>) => {

        if (!newStates) {
          this.sanctuaryStates$.next({});
          return;
        }

        this.sanctuaryStates$.next(newStates);
      }
      )
    );


  }

  private setupGameListeners(): void {

    this.subscriptions.add(
      this.gameSocket.onAbandonGame().subscribe(() => {
        this.gameFacade.endTurn();
        this.gameAbandonedSubject.next();
      })
    );

    this.subscriptions.add(
      this.gameSocket.onGameTerminated().subscribe((message) => {
        this.gameTerminatedSubject.next(message);
      })
    );

    this.subscriptions.add(
      this.gameSocket.onPlayersUpdated().subscribe((players) => {
        this.gameFacade.setPlayers(players);
        this.gameFacade.splitPlayerInTeams();
      })
    );

    this.subscriptions.add(
      this.gameSocket.onTeamsUpdated().subscribe((teams) => {
        this.gameFacade.setTeams(teams);
      })
    );

    this.subscriptions.add(
      this.gameSocket.onBoardUpdated().subscribe((board) => {
        this.gameFacade.updateBoard(board);
      })
    );

    this.subscriptions.add(
      this.gameSocket.onDebugMode().subscribe(({ newState }) => {
        this.gameFacade.updateDebugMode(newState);
      })
    );

  }

  private setupMovementListeners(): void {
    const handleMove = (payload: { roomId?: string; board: GameBoard; newPosition: Vec2 }) => {
      if (payload.roomId && payload.roomId !== this.gameFacade.roomId) return;
      this.gameFacade.updateAfterServerMove(payload.board, payload.newPosition);

      this.playerMovedSubject.next();
      if (this.gameFacade.isMyTurn) {
        this.requestInteractionState();
        this.movementSocket.requestMovementState(this.gameFacade.roomId);
      }
    };

    this.subscriptions.add(this.movementSocket.onMovePlayer().subscribe(handleMove));
    this.subscriptions.add(this.actionSocket.onSpaceShipBoarded().subscribe(handleMove));
    this.subscriptions.add(this.actionSocket.onSpaceShipUnBoarded().subscribe(handleMove));
    this.subscriptions.add(
      this.movementSocket.onMovementState().subscribe(state => {
        if (state.roomId && state.roomId !== this.gameFacade.roomId) return;
        if (state.playerId !== this.gameFacade.myPlayer.playerId) return;
        if (state.board) this.gameFacade.updateBoard(state.board);
        this.gameFacade.setMovementRemaining(
          state.baseMovesRemaining ?? state.movesRemaining,
          state.bonusMovesRemaining ?? 0,
        );
        this.playerMovesService.setAccessiblePositions(state.accessiblePositions ?? []);
        this.playerMovedSubject.next();
        if (this.gameFacade.isMyTurn && !this.gameFacade.isDebugMode &&
            this.gameFacade.nActionsRemaining <= 0 && (state.accessiblePositions?.length ?? 0) === 0) {
          this.endTurn();
        }
      })
    );
    this.subscriptions.add(
      this.movementSocket.onMovementRejected().subscribe(() => {
        if (this.gameFacade.isMyTurn) this.movementSocket.requestMovementState(this.gameFacade.roomId);
      })
    );

  }

  private setupActionListeners(): void {
    this.subscriptions.add(
      this.actionSocket.onInteractionState().subscribe(({ actionablePositions }) => {
        this.actionService.setInteractionState(actionablePositions ?? []);
      })
    );
    this.subscriptions.add(
      this.actionSocket.onInteractionResolved().subscribe(result => {
        if (result.kind === 'sanctuaryChoice' && result.targetPosition && result.sanctuaryType && result.sanctuaryId) {
          this.actionService.prepareSanctuary({
            targetPosition: result.targetPosition,
            sanctuaryType: result.sanctuaryType,
            sanctuaryId: result.sanctuaryId,
          });
          return;
        }
        this.actionService.isWaitingForResponse = false;
        this.actionService.isSanctuaryAction = false;
        this.actionService.setInteractionState([]);
        if (result.actionsRemaining !== undefined) this.gameFacade.setActionsRemaining(result.actionsRemaining);
        this.gameFacade.setActionMode(false);
        if (this.gameFacade.isMyTurn) this.movementSocket.requestMovementState(this.gameFacade.roomId);
      })
    );

    this.subscriptions.add(
      this.actionSocket.onInteractionRejected().subscribe(() => {
        this.actionService.isWaitingForResponse = false;
        this.requestInteractionState();
      })
    );
    this.subscriptions.add(
      this.actionSocket.onToggleDoor().subscribe(({ updatedBoard }: { updatedBoard: GameBoard }) => {
        this.gameFacade.updateBoard(updatedBoard);
        this.doorToggledSubject.next();
      })
    );

    this.subscriptions.add(
      this.actionSocket.onSanctuaryAction().subscribe(({ currPlayer }) => {
        this.gameFacade.updatePlayerAfterSanctuary(currPlayer);
      })
    );
  }

  requestInteractionState(): void {
    this.actionService.beginInteractionStateRequest();
    this.actionSocket.requestInteractionState(this.gameFacade.roomId);
  }

  private setupCtfListeners(): void {
    this.subscriptions.add(
      this.gameSocket.onGameOverCTF().subscribe((winner) => {

        const teams = this.gameFacade.teams;
        const myName = this.gameFacade.myPlayer.character.characterName;
        const winnerName = winner.character.characterName;

        const winnerTeam = getTeamOfPlayer(teams, winnerName);
        const myTeam = getTeamOfPlayer(teams, myName);

        const message = winnerTeam === myTeam
          ? this.translate.instant('game.ctfVictorySelf', { winner: winnerName })
          : this.translate.instant('game.ctfVictoryOther', { winner: winnerName, team: winnerTeam });

        this.ctfGameOverSubject.next(message);
      })
    );
  }

}
