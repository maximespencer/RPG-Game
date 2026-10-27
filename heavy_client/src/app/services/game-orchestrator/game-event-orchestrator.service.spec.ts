/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { ActionService } from '@app/services/game-actions/action.service';
import { GameSocketService } from '@app/services/game-sockets/game-socket.service';
import { GameStateFacadeService } from '@app/services/game-state-facade/game-state-facade.service';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { PlayerMovesService } from '@app/services/player-moves/player-moves.service';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { SanctuaryData } from '@common/interfaces/sanctuary-data.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers } from '@common/mocks/player-mocks';
import { Subject } from 'rxjs';
import { GameEventOrchestratorService } from './game-event-orchestrator.service';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('GameEventOrchestratorService', () => {
  let service: GameEventOrchestratorService;
  let gameFacadeSpy: jasmine.SpyObj<GameStateFacadeService>;
  let turnSocketSpy: jasmine.SpyObj<TurnSocketService>;
  let gameSocketSpy: jasmine.SpyObj<GameSocketService>;
  let movementSocketSpy: jasmine.SpyObj<MovementSocketService>;
  let actionSocketSpy: jasmine.SpyObj<ActionSocketService>;
  let playerMovesServiceSpy: jasmine.SpyObj<PlayerMovesService>;
  let attributeServiceSpy: jasmine.SpyObj<AttributeService>;
  let actionServiceSpy: jasmine.SpyObj<ActionService>;

  let nextTurnCountdownSubject: Subject<{ nextPlayer: Player }>;
  let startTurnSubject: Subject<string>;
  let timerEndSubject: Subject<string>;
  let abandonGameSubject: Subject<string>;
  let gameTerminatedSubject: Subject<string>;
  let playersUpdatedSubject: Subject<Player[]>;
  let boardUpdatedSubject: Subject<GameBoard>;
  let gameOverCTFSubject: Subject<Player>;
  let teamsUpdatedSubject: Subject<TeamInfo[]>;
  let debugModeSubject: Subject<{ newState: boolean }>;
  let movePlayerSubject: Subject<{ board: GameBoard; newPosition: { x: number; y: number }; moveType: MoveType }>;
  let toggleDoorSubject: Subject<{ updatedBoard: GameBoard }>;
  let boardSapceShip: Subject<{ board: GameBoard, newPosition: Vec2, moveType: MoveType }>;
  let unboardSpaceShip: Subject<{ board: GameBoard, newPosition: Vec2, moveType: MoveType }>;
  let sanctuaryStates: Subject<Record<string, SanctuaryData>>;
  let normalSanctuarySubject: Subject<{ currPlayer: Player }>;
  let interactionResolvedSubject: Subject<{
    kind: string;
    actionsRemaining?: number;
    targetPosition?: Vec2;
    sanctuaryType?: ObjectType;
    sanctuaryId?: string;
  }>;
  let interactionRejectedSubject: Subject<{ message: string }>;
  let interactionStateSubject: Subject<{ actionablePositions: Vec2[] }>;
  let movementStateSubject: Subject<{
    playerId: string;
    movesRemaining: number;
    accessiblePositions: Vec2[];
  }>;
  let movementRejectedSubject: Subject<{ message: string }>;

  const mockBoard: GameBoard = { tiles: [] } as GameBoard;
  const mockPlayers1 = structuredClone(mockPlayers);

  beforeEach(() => {
    gameFacadeSpy = jasmine.createSpyObj(
      'GameStateFacadeService',
      [
        'endTurn',
        'startTurn',
        'setNextTurn',
        'setPlayers',
        'splitPlayerInTeams',
        'updateBoard',
        'toggleDebugMode',
        'updateDebugMode',
        'updateAfterMove',
        'setTeams',
        'updateAfterServerMove',
        'updatePlayerAfterSanctuary',
        'setMovementRemaining',
        'setActionsRemaining',
        'setActionMode'
      ],
      {
        roomId: 'room123',
        isMyTurn: false,

      }
    );

    Object.defineProperty(gameFacadeSpy, 'teams', {
      value: [
        {
          name: 'A',
          members: [
            { character: { characterName: 'Alice' } },
            { character: { characterName: 'Bob' } }
          ]
        },
        {
          name: 'B',
          members: [
            { character: { characterName: 'Charlie' } },
            { character: { characterName: 'David' } }
          ]
        }
      ],
      writable: false
    });

    Object.defineProperty(gameFacadeSpy, 'myPlayer', {
      value: {
        character: { characterName: 'Alice' }
      },
      writable: false
    });


    nextTurnCountdownSubject = new Subject();
    startTurnSubject = new Subject();
    timerEndSubject = new Subject();
    abandonGameSubject = new Subject();
    gameTerminatedSubject = new Subject();
    playersUpdatedSubject = new Subject();
    boardUpdatedSubject = new Subject();
    debugModeSubject = new Subject();
    movePlayerSubject = new Subject();
    toggleDoorSubject = new Subject();
    boardSapceShip = new Subject();
    unboardSpaceShip = new Subject();
    gameOverCTFSubject = new Subject();
    teamsUpdatedSubject = new Subject();
    sanctuaryStates = new Subject();
    normalSanctuarySubject = new Subject();
    interactionResolvedSubject = new Subject();
    interactionRejectedSubject = new Subject();
    interactionStateSubject = new Subject();
    movementStateSubject = new Subject();
    movementRejectedSubject = new Subject();

    turnSocketSpy = jasmine.createSpyObj('TurnSocketService', [
      'endTurn',
      'onNextTurnCountdown',
      'onStartTurn',
      'onTimerEnd',
    ]);

    turnSocketSpy.onNextTurnCountdown.and.returnValue(nextTurnCountdownSubject.asObservable());
    turnSocketSpy.onStartTurn.and.returnValue(startTurnSubject.asObservable());
    turnSocketSpy.onTimerEnd.and.returnValue(timerEndSubject.asObservable());

    gameSocketSpy = jasmine.createSpyObj('GameSocketService', [
      'emitAbandonGame',
      'emitDebugMode',
      'onAbandonGame',
      'onGameTerminated',
      'onPlayersUpdated',
      'onBoardUpdated',
      'onDebugMode',
      'onGameOverCTF',
      'onTeamsUpdated'
    ]);

    gameSocketSpy.onAbandonGame.and.returnValue(abandonGameSubject.asObservable());
    gameSocketSpy.onGameTerminated.and.returnValue(gameTerminatedSubject.asObservable());
    gameSocketSpy.onPlayersUpdated.and.returnValue(playersUpdatedSubject.asObservable());
    gameSocketSpy.onBoardUpdated.and.returnValue(boardUpdatedSubject.asObservable());
    gameSocketSpy.onDebugMode.and.returnValue(debugModeSubject.asObservable());
    gameSocketSpy.onGameOverCTF.and.returnValue(gameOverCTFSubject.asObservable());
    gameSocketSpy.onTeamsUpdated.and.returnValue(teamsUpdatedSubject.asObservable());

    attributeServiceSpy = jasmine.createSpyObj('AttributeService', ['getLifeAttribute']);
    actionServiceSpy = jasmine.createSpyObj(
      'ActionService',
      ['setInteractionState', 'beginInteractionStateRequest', 'prepareSanctuary', 'reset', 'hasUsedSameTypeSanctuary'],
      { sanctuaryType: 'HealingSanctuary' }
    );
    movementSocketSpy = jasmine.createSpyObj('MovementSocketService', [
      'onMovePlayer',
      'onMovementState',
      'onMovementRejected',
      'requestMovementState',
    ]);
    movementSocketSpy.onMovePlayer.and.returnValue(movePlayerSubject.asObservable());
    movementSocketSpy.onMovementState.and.returnValue(movementStateSubject.asObservable());
    movementSocketSpy.onMovementRejected.and.returnValue(movementRejectedSubject.asObservable());

    actionSocketSpy = jasmine.createSpyObj('ActionSocketService', [
      'onToggleDoor',
      'onSpaceShipBoarded',
      'onSpaceShipUnBoarded',
      'onSanctuaryAction',
      'sendSanctuaryAction',
      'onSanctuaryUpdate',
      'sendInteraction',
      'onInteractionResolved',
      'onInteractionRejected',
      'requestInteractionState',
      'onInteractionState'
    ]);
    actionSocketSpy.onToggleDoor.and.returnValue(toggleDoorSubject.asObservable());
    actionSocketSpy.onSpaceShipBoarded.and.returnValue(boardSapceShip.asObservable());
    actionSocketSpy.onSpaceShipUnBoarded.and.returnValue(unboardSpaceShip.asObservable());
    actionSocketSpy.onSanctuaryAction.and.returnValue(normalSanctuarySubject.asObservable());
    actionSocketSpy.onSanctuaryUpdate.and.returnValue(sanctuaryStates.asObservable());
    actionSocketSpy.onInteractionResolved.and.returnValue(interactionResolvedSubject.asObservable());
    actionSocketSpy.onInteractionRejected.and.returnValue(interactionRejectedSubject.asObservable());
    actionSocketSpy.onInteractionState.and.returnValue(interactionStateSubject.asObservable());

    playerMovesServiceSpy = jasmine.createSpyObj('PlayerMovesService', ['setAccessiblePositions']);

    TestBed.configureTestingModule({
      providers: [provideFrenchTranslations(), 
        GameEventOrchestratorService,
        { provide: GameStateFacadeService, useValue: gameFacadeSpy },
        { provide: TurnSocketService, useValue: turnSocketSpy },
        { provide: GameSocketService, useValue: gameSocketSpy },
        { provide: MovementSocketService, useValue: movementSocketSpy },
        { provide: ActionSocketService, useValue: actionSocketSpy },
        { provide: PlayerMovesService, useValue: playerMovesServiceSpy },
        { provide: AttributeService, useValue: attributeServiceSpy },
        { provide: ActionService, useValue: actionServiceSpy },
      ],
    });

    service = TestBed.inject(GameEventOrchestratorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('initializeListeners', () => {
    it('should unsubscribe existing subscriptions and set up new listeners', () => {
      const unsubscribeSpy = spyOn(service, 'unsubscribeEvents');
      const setupTurnSpy = spyOn(service as never, 'setupTurnListeners');
      const setupGameSpy = spyOn(service as never, 'setupGameListeners');
      const setupMovementSpy = spyOn(service as never, 'setupMovementListeners');
      const setupActionSpy = spyOn(service as never, 'setupActionListeners');

      service.initializeListeners();

      expect(unsubscribeSpy).toHaveBeenCalled();
      expect(setupTurnSpy).toHaveBeenCalled();
      expect(setupGameSpy).toHaveBeenCalled();
      expect(setupMovementSpy).toHaveBeenCalled();
      expect(setupActionSpy).toHaveBeenCalled();
    });
  });

  describe('unsubscribeEvents', () => {
    it('should unsubscribe from all subscriptions', () => {
      service.initializeListeners();
      const unsubscribeSpy = spyOn(service['subscriptions'], 'unsubscribe');

      service.unsubscribeEvents();

      expect(unsubscribeSpy).toHaveBeenCalled();
    });
  });

  describe('endTurn', () => {
    it('should call gameFacade.endTurn and turnSocket.endTurn with roomId', () => {
      service.endTurn();

      expect(gameFacadeSpy.endTurn).toHaveBeenCalled();
      expect(turnSocketSpy.endTurn).toHaveBeenCalledWith('room123');
    });
  });

  describe('abandonGame', () => {
    it('should emit abandon game event with roomId', () => {
      service.abandonGame();

      expect(gameSocketSpy.emitAbandonGame).toHaveBeenCalledWith('room123');
    });
  });

  describe('toggleDebugMode', () => {
    it('should toggle debug mode and emit new state', () => {
      gameFacadeSpy.toggleDebugMode.and.returnValue(true);

      service.toggleDebugMode();

      expect(gameFacadeSpy.toggleDebugMode).toHaveBeenCalled();
      expect(gameSocketSpy.emitDebugMode).toHaveBeenCalledWith('room123', true);
    });

    it('should handle debug mode toggling to false', () => {
      gameFacadeSpy.toggleDebugMode.and.returnValue(false);

      service.toggleDebugMode();

      expect(gameFacadeSpy.toggleDebugMode).toHaveBeenCalled();
      expect(gameSocketSpy.emitDebugMode).toHaveBeenCalledWith('room123', false);
    });
  });

  describe('Turn Listeners', () => {
    beforeEach(() => {
      service.initializeListeners();
    });

    it('should handle onNextTurnCountdown and set next turn', () => {
      const nextPlayer = mockPlayers1[0];

      nextTurnCountdownSubject.next({ nextPlayer });

      expect(gameFacadeSpy.setNextTurn).toHaveBeenCalledWith(nextPlayer);
    });

    it('should handle onStartTurn and emit turnStarted event', (done) => {
      service.turnStarted$.subscribe(() => {
        expect(gameFacadeSpy.startTurn).toHaveBeenCalled();
        done();
      });

      startTurnSubject.next('player-socketId');
    });

    it('should handle onTimerEnd and end turn if it is my turn', () => {
      Object.defineProperty(gameFacadeSpy, 'isMyTurn', {
        get: () => true,
        configurable: true,
      });

      timerEndSubject.next('timer-ended');

      expect(gameFacadeSpy.endTurn).toHaveBeenCalled();
      expect(turnSocketSpy.endTurn).toHaveBeenCalledWith('room123');
    });

    it('should handle onTimerEnd but not end turn if it is not my turn', () => {
      Object.defineProperty(gameFacadeSpy, 'isMyTurn', {
        get: () => false,
        configurable: true,
      });

      timerEndSubject.next('timer-ended');

      expect(gameFacadeSpy.endTurn).not.toHaveBeenCalled();
      expect(turnSocketSpy.endTurn).not.toHaveBeenCalled();
    });
  });

  describe('Game Listeners', () => {
    beforeEach(() => {
      service.initializeListeners();
    });

    it('should handle onAbandonGame and emit gameAbandoned event', (done) => {
      service.gameAbandoned$.subscribe(() => {
        expect(gameFacadeSpy.endTurn).toHaveBeenCalled();
        done();
      });

      abandonGameSubject.next(GameEvents.AbandonGame);
    });

    it('should handle onGameTerminated and emit gameTerminated event with message', (done) => {
      const message = 'Game over - player disconnected';

      service.gameTerminated$.subscribe((msg) => {
        expect(msg).toBe(message);
        done();
      });

      gameTerminatedSubject.next(message);
    });

    it('should handle onPlayersUpdated and update players', () => {
      const players = mockPlayers1;

      playersUpdatedSubject.next(players);

      expect(gameFacadeSpy.setPlayers).toHaveBeenCalledWith(players);
      expect(gameFacadeSpy.splitPlayerInTeams).toHaveBeenCalled();
    });

    it('should handle onBoardUpdated and update board', () => {
      boardUpdatedSubject.next(mockBoard);

      expect(gameFacadeSpy.updateBoard).toHaveBeenCalledWith(mockBoard);
    });

    it('should handle onDebugMode and update debug mode state', () => {
      const newState = true;

      debugModeSubject.next({ newState });

      expect(gameFacadeSpy.updateDebugMode).toHaveBeenCalledWith(newState);
    });
  });

  describe('Movement Listeners', () => {
    beforeEach(() => {
      service.initializeListeners();
    });

    it('should handle onMovePlayer and emit playerMoved event', (done) => {
      const payload = {
        board: mockBoard,
        newPosition: { x: 1, y: 1 },
        moveType: MoveType.ArrowMove,
      };

      service.playerMoved$.subscribe(() => {
        expect(gameFacadeSpy.updateAfterServerMove).toHaveBeenCalledWith(mockBoard, { x: 1, y: 1 });
        done();
      });

      movePlayerSubject.next(payload);
    });

    it('should apply a server-confirmed move', () => {
      const payload = {
        board: mockBoard,
        newPosition: { x: 1, y: 1 },
        moveType: MoveType.DebugJump,
      };

      movePlayerSubject.next(payload);

      expect(gameFacadeSpy.updateAfterServerMove).toHaveBeenCalled();
    });
  });

  describe('Action Listeners', () => {
    beforeEach(() => {
      service.initializeListeners();
    });

    it('should handle onToggleDoor and emit doorToggled event', (done) => {
      const updatedBoard = mockBoard;

      service.doorToggled$.subscribe(() => {
        expect(gameFacadeSpy.updateBoard).toHaveBeenCalledWith(updatedBoard);
        done();
      });

      toggleDoorSubject.next({ updatedBoard });
    });

    it('should handle onSanctuaryAction and update player after sanctuary', () => {
      const currPlayer = mockPlayers1[0];

      normalSanctuarySubject.next({ currPlayer });

      expect(gameFacadeSpy.updatePlayerAfterSanctuary)
        .toHaveBeenCalledWith(currPlayer);
    });
  });

  describe('Event emissions', () => {
    beforeEach(() => {
      service.initializeListeners();
    });

    it('should emit gameAbandoned$ when game is abandoned', (done) => {
      service.gameAbandoned$.subscribe(() => {
        expect(gameFacadeSpy.endTurn).toHaveBeenCalled();
        done();
      });

      abandonGameSubject.next(GameEvents.AbandonGame);
    });

    it('should emit gameTerminated$ with message when game terminates', (done) => {
      const message = 'Game terminated';

      service.gameTerminated$.subscribe((msg) => {
        expect(msg).toBe(message);
        done();
      });

      gameTerminatedSubject.next(message);
    });

    it('should emit playerMoved$ when player moves', (done) => {
      service.playerMoved$.subscribe(() => {
        expect(gameFacadeSpy.updateAfterServerMove).toHaveBeenCalled();
        done();
      });

      movePlayerSubject.next({
        board: mockBoard,
        newPosition: { x: 1, y: 1 },
        moveType: MoveType.DebugJump,
      });
    });

    it('should emit doorToggled$ when door is toggled', (done) => {
      service.doorToggled$.subscribe(() => {
        expect(gameFacadeSpy.updateBoard).toHaveBeenCalled();
        done();
      });

      toggleDoorSubject.next({ updatedBoard: mockBoard });
    });

    it('should emit turnStarted$ when turn starts', (done) => {
      service.turnStarted$.subscribe(() => {
        expect(gameFacadeSpy.startTurn).toHaveBeenCalled();
        done();
      });

      startTurnSubject.next('player-socketId');
    });
  });

  it('should emit the correct CTF game over message when gameSocket emits onGameOverCTF', (done) => {
    const winner = {
      character: { characterName: 'Bob' }
    } as Player;

    service.initializeListeners();

    service.ctfGameOver$.subscribe((message) => {
      expect(message).toBe(
        'Bob a récupéré le drapeau. 🎉 Félicitations ! Votre équipe a gagné !'
      );
      done();
    });

    gameOverCTFSubject.next(winner);
  });

  it('should emit the losing CTF game over message when the enemy team wins', (done) => {
    const winner = {
      character: { characterName: 'Charlie' }
    } as Player;

    service.initializeListeners();

    service.ctfGameOver$.subscribe((message) => {
      expect(message).toBe(
        'Charlie a récupéré le drapeau. L’équipe B a remporté la victoire !'
      );
      done();
    });

    gameOverCTFSubject.next(winner);
  });

  describe('sanctuaryAction', () => {
    it('should send sanctuary action with correct params', () => {
      actionServiceSpy.sanctuaryPosition = { x: 2, y: 3 };

      service.sanctuaryAction(SanctuaryMode.Gamble);

      expect(actionSocketSpy.sendInteraction).toHaveBeenCalledWith(
        'room123',
        { x: 2, y: 3 },
        SanctuaryMode.Gamble
      );
    });
  });

  it('should replace the teams when a player drops into a CTF game', () => {
    service.initializeListeners();
    const teams = [{ name: 'A', members: [] }] as unknown as TeamInfo[];

    teamsUpdatedSubject.next(teams);

    expect(gameFacadeSpy.setTeams).toHaveBeenCalledWith(teams);
  });
});
