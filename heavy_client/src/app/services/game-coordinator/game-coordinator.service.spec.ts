/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { GameOpsHandlerService } from '@app/services/game-ops-handler/game-ops-handler.service';
import { GameEventOrchestratorService } from '@app/services/game-orchestrator/game-event-orchestrator.service';
import { GameStateFacadeService } from '@app/services/game-state-facade/game-state-facade.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Team } from '@common/enums/team.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { mockPlayers as testPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { gameTile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { GameCoordinatorService } from './game-coordinator.service';

describe('GameCoordinatorService', () => {
  let service: GameCoordinatorService;
  let mockGameState: jasmine.SpyObj<GameStateFacadeService>;
  let mockEventOrchestrator: jasmine.SpyObj<GameEventOrchestratorService>;
  let mockOpsHandler: jasmine.SpyObj<GameOpsHandlerService>;

  const mockPlayer1: Player = testPlayers[0];
  const mockPlayer2: Player = testPlayers[1];

  const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);

  const mockGame: Game = {
    roomId: '123',
    players: [mockPlayer1, mockPlayer2],
    mapId: '456',
    maxPlayers: 2,
    isLocked: true,
    board: mockBoard,
    boardSize: BoardSize.Small,
    isDebug: false,
    gameMode: GameType.Classic,
  };

  beforeEach(() => {

    mockGameState = jasmine.createSpyObj('GameStateFacadeService', [
      'initGame',
      'initializeMyPlayer',
      'setNextTurn',
      'startTurn',
      'increaseAction',
      'decreaseAction',
      'updateAfterCombat',
      'setActionMode',
      'shouldTurnEnd',
      'isOnSpaceShip',
      'resetGameState'
    ]);

    mockEventOrchestrator = jasmine.createSpyObj('GameEventOrchestratorService', [
      'endTurn',
      'abandonGame',
      'toggleDebugMode',
      'initializeListeners',
      'unsubscribeEvents',
      'sanctuaryAction',
      'resetActionService',
      'requestInteractionState'
    ]);

    mockOpsHandler = jasmine.createSpyObj('GameOpsHandlerService', [
      'handleMove',
      'handleDebugJump',
      'getAccessibleTiles',
      'isTileAccessible',
      'handleActionOnTile',
      'isActionPossible',
      'isOnSpaceShip',
      'clearSanctuaryAction',
    ]);

    TestBed.configureTestingModule({
      providers: [
        GameCoordinatorService,
        { provide: GameStateFacadeService, useValue: mockGameState },
        { provide: GameEventOrchestratorService, useValue: mockEventOrchestrator },
        { provide: GameOpsHandlerService, useValue: mockOpsHandler },
      ]
    });

    service = TestBed.inject(GameCoordinatorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getters', () => {
    it('should get isSanctuaryAction from opsHandler', () => {
      const VALUE = true;

      Object.defineProperty(mockOpsHandler, 'isSanctuaryAction', {
        get: () => VALUE,
      });

      expect(service.isSanctuaryAction).toBe(VALUE);
    });

    it('should get roomId', () => {
      const mockId = '1234';
      mockGameState.roomId = mockId;
      expect(service.roomId).toEqual(mockId);
    });

    it('should get game mode', () => {
      Object.defineProperty(mockGameState, 'gameMode', {
        get: () => GameType.Ctf,
      });

      expect(service.gameMode).toEqual(GameType.Ctf);
    });


    it('should get myPlayer', () => {
      const mockPlayer = mockPlayer1;
      Object.defineProperty(mockGameState, 'myPlayer', {
        get: () => mockPlayer1,
      });
      expect(service.myPlayer).toEqual(mockPlayer);
    });

    it('should get currenPlayer', () => {
      const mockPlayer = mockPlayer2;
      Object.defineProperty(mockGameState, 'currentPlayer', {
        get: () => mockPlayer,
      });
      expect(service.currPlayer).toEqual(mockPlayer);
    });

    it('should get nextPlayer', () => {
      const mockPlayer = mockPlayer1;
      Object.defineProperty(mockGameState, 'nextPlayer', {
        get: () => mockPlayer,
      });
      expect(service.nextPlayer).toEqual(mockPlayer);
    });

    it('should get players', () => {
      const mockPlayers = [mockPlayer1, mockPlayer2];
      Object.defineProperty(mockGameState, 'players', {
        get: () => mockPlayers,
      });
      expect(service.players).toEqual(jasmine.objectContaining(mockPlayers));
    });

    it('should get if my player is organizer', () => {
      Object.defineProperty(mockGameState, 'isOrganizer', {
        get: () => true,
      });
      expect(service.isOrganizer).toBeTrue();
    });

    it('should get teams', () => {
      const mockTeams: TeamInfo[] = [
        { name: Team.TeamA, members: [mockPlayer1] },
        { name: Team.TeamB, members: [mockPlayer2] },
      ];

      Object.defineProperty(mockGameState, 'teams', {
        get: () => mockTeams,
      });

      expect(service.teams).toEqual(jasmine.objectContaining(mockTeams));
    });

    it('should get the board', () => {
      Object.defineProperty(mockGameState, 'currentBoard', {
        get: () => mockBoard,
      });
      expect(service.board).toEqual(mockBoard);
    });

    it('should get board size', () => {
      Object.defineProperty(mockGameState, 'boardSize', {
        get: () => BoardSize.Medium,
      });
      expect(service.boardSize).toEqual(BoardSize.Medium);
    });
  });

  it('should get isMyTurn value', () => {
    Object.defineProperty(mockGameState, 'isMyTurn', {
      get: () => true,
    });
    expect(service.isMyTurn).toBeTrue();
  });

  it('should get the turn phase', () => {
    Object.defineProperty(mockGameState, 'turnPhase', {
      get: () => TurnPhase.Turn,
    });
    expect(service.turnPhase).toEqual(TurnPhase.Turn);
  });

  it('should get number of remaining moves', () => {
    const nMoves = 4;
    Object.defineProperty(mockGameState, 'movesRemaining', {
      get: () => nMoves,
    });
    expect(service.nMovesRemaining).toEqual(nMoves);
  });

  it('should get isAction', () => {
    Object.defineProperty(mockGameState, 'isActionMode', {
      get: () => true,
    });
    expect(service.isActionMode).toBeTrue();
  });

  it('should number of remaining actions', () => {
    const nActions = 1;
    Object.defineProperty(mockGameState, 'nActionsRemaining', {
      get: () => nActions,
    });
    expect(service.nActionsRemaining).toEqual(nActions);
  });

  describe('game session methods', () => {
    it('should call game state initGame', () => {
      mockGameState.initGame.and.returnValue();
      service.initGame(mockGame);

      expect(mockGameState.initGame).toHaveBeenCalledWith(mockGame);
    });

    it('should pick up the turn where it is when entering a game in progress', () => {
      const game = { ...mockGame, currPlayer: mockPlayer2 };
      service.enterGameInProgress({ game, player: mockPlayer1, isTurnStarting: true });
      expect(mockGameState.setNextTurn).toHaveBeenCalledWith(mockPlayer2);
      expect(mockGameState.startTurn).not.toHaveBeenCalled();

      service.enterGameInProgress({ game, player: mockPlayer1, isTurnStarting: false });
      expect(mockGameState.startTurn).toHaveBeenCalled();
    });

    it('should call initializeListeners from eventOrchestrator', () => {
      mockEventOrchestrator.initializeListeners.and.returnValue();
      service.initEventListeners();

      expect(mockEventOrchestrator.initializeListeners).toHaveBeenCalled();
    });

    it('should call unsubscribeEvents', () => {
      mockEventOrchestrator.unsubscribeEvents.and.returnValue();
      service.cleanupGame();

      expect(mockEventOrchestrator.unsubscribeEvents).toHaveBeenCalled();
    });
  });

  describe('data setters and updates (delegation to game state)', () => {
    it('should call intializaMyPlayer', () => {
      mockGameState.initializeMyPlayer.and.returnValue();
      service.initializeMyPlayer(mockPlayer1);

      expect(mockGameState.initializeMyPlayer).toHaveBeenCalledWith(mockPlayer1);
    });

    it('should call increaseActions', () => {
      mockGameState.increaseAction.and.returnValue();
      service.increaseAction();

      expect(mockGameState.increaseAction).toHaveBeenCalled();
    });

    it('should call decreaseActions', () => {
      mockGameState.decreaseAction.and.returnValue();
      service.decreaseAction();

      expect(mockGameState.decreaseAction).toHaveBeenCalled();
    });

    it('should call updateAfterCombat', () => {
      mockGameState.updateAfterCombat.and.returnValue();
      const mockPlayers = [mockPlayer1, mockPlayer2];
      service.updateAfterCombat(mockBoard, mockPlayers);

      expect(mockGameState.updateAfterCombat).toHaveBeenCalledWith(mockBoard, mockPlayers);
    });

    it('should activate action mode', () => {
      mockGameState.setActionMode.and.returnValue();
      service.activateActionMode();

      expect(mockGameState.setActionMode).toHaveBeenCalledWith(true);
    });
  });

  describe('user ops (delegates to opsHandler)', () => {

    it('should call clearSanctuaryAction on opsHandler', () => {
      mockOpsHandler.clearSanctuaryAction = jasmine.createSpy();

      service.clearSanctuaryAction();

      expect(mockOpsHandler.clearSanctuaryAction).toHaveBeenCalled();
    });

    it('should call handleMove', () => {
      const direction = DIRECTIONS.north;
      const accessibleTiles: GameTile[] = [];

      mockOpsHandler.handleMove.and.returnValue();
      service.handleMove(direction, accessibleTiles);

      expect(mockOpsHandler.handleMove).toHaveBeenCalledWith(direction, accessibleTiles);
    });

    it('should call handleDebugJump', () => {
      const mockId = 'tile-1-1';

      mockOpsHandler.handleDebugJump.and.returnValue();
      service.handleDebugJump(mockId);

      expect(mockOpsHandler.handleDebugJump).toHaveBeenCalledWith(mockId);
    });

    it('should call getAccessibleTiles and return tiles', () => {
      const mockTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];
      mockOpsHandler.getAccessibleTiles.and.returnValue(mockTiles);

      expect(service.getAccessibleTiles()).toEqual(mockTiles);
    });

    it('should call isTileAccessible and return bool', () => {
      const mockTile = gameTile(1, 1, TileType.Sky);
      const accessibleTiles: GameTile[] = [mockTile];
      mockOpsHandler.isTileAccessible.and.returnValue(true);
      expect(service.isTileAccessible(mockTile, accessibleTiles)).toBeTrue();
    });

    it('should call handleActionOnTile', () => {
      const mockTile = gameTile(1, 1, TileType.Moon);
      mockOpsHandler.handleActionOnTile.and.returnValue();
      service.handleActionOnTile(mockTile);

      expect(mockOpsHandler.handleActionOnTile).toHaveBeenCalledWith(mockTile);
    });
  });

  describe('event emissions (delegates to eventOrchestrator)', () => {
    it('should call endTurn', () => {
      mockEventOrchestrator.endTurn.and.returnValue();
      service.stopTurn();

      expect(mockEventOrchestrator.endTurn).toHaveBeenCalled();
    });

    it('should call abandonGame', () => {
      mockEventOrchestrator.endTurn.and.returnValue();
      mockEventOrchestrator.abandonGame.and.returnValue();

      service.abandonGame();
      expect(mockEventOrchestrator.abandonGame).toHaveBeenCalled();
    });

    it('should call toggleDebugMode', () => {
      mockEventOrchestrator.toggleDebugMode.and.returnValue();
      service.toggleDebugMode();

      expect(mockEventOrchestrator.toggleDebugMode).toHaveBeenCalled();
    });
  });

  describe('game logic', () => {

    const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];
    let stopTurnSpy: jasmine.Spy<() => void>;

    beforeEach(() => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true,
      });

      mockEventOrchestrator.endTurn.and.returnValue();
      stopTurnSpy = spyOn(service, 'stopTurn');
    });

    it('should call stop turn if the turn should end', () => {
      mockGameState.shouldTurnEnd.and.returnValue(true);
      mockOpsHandler.isActionPossible.and.returnValue(false);

      service.handleIfTurnShouldEnd(accessibleTiles);

      expect(mockGameState.shouldTurnEnd).toHaveBeenCalledWith(accessibleTiles);
      expect(mockOpsHandler.isActionPossible).toHaveBeenCalled();
      expect(stopTurnSpy).toHaveBeenCalled();
    });

    it('should not stop turn if not my turn', () => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true,
      });

      service.handleIfTurnShouldEnd(accessibleTiles);

      expect(mockGameState.shouldTurnEnd).not.toHaveBeenCalled();
      expect(mockOpsHandler.isActionPossible).not.toHaveBeenCalled();
      expect(stopTurnSpy).not.toHaveBeenCalled();
    });

    it('should not stop turn if shouldTurnEnd if false', () => {
      mockGameState.shouldTurnEnd.and.returnValue(false);
      mockOpsHandler.isActionPossible.and.returnValue(false);

      service.handleIfTurnShouldEnd(accessibleTiles);

      expect(mockGameState.shouldTurnEnd).toHaveBeenCalledWith(accessibleTiles);
      expect(mockOpsHandler.isActionPossible).not.toHaveBeenCalled();
      expect(stopTurnSpy).not.toHaveBeenCalled();
    });

    it('should not stop during a transient empty movement state while an action remains', () => {
      Object.defineProperty(mockGameState, 'nActionsRemaining', { get: () => 1, configurable: true });

      service.handleIfTurnShouldEnd([]);

      expect(mockGameState.shouldTurnEnd).not.toHaveBeenCalled();
      expect(mockOpsHandler.isActionPossible).not.toHaveBeenCalled();
      expect(stopTurnSpy).not.toHaveBeenCalled();
    });
  });

  describe('handleSanctuaryAction', () => {
    it('should call eventOrchestrator.sanctuaryAction with correct params', () => {
      const ACTION = 'normal';

      mockEventOrchestrator.sanctuaryAction = jasmine.createSpy();

      service.handleSanctuaryAction(ACTION);

      expect(mockEventOrchestrator.sanctuaryAction).toHaveBeenCalledWith(
        ACTION
      );
    });

  });
});
