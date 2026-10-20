/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { SPACESHIP_BONUS } from '@app/consts/spaceship-bonus.consts';
import { ActionService } from '@app/services/game-actions/action.service';
import { PlayerMovesService } from '@app/services/player-moves/player-moves.service';
import { GameStateFacadeService } from '@app/services/game-state-facade/game-state-facade.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { gameTile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { GameOpsHandlerService } from './game-ops-handler.service';

describe('GameOpsHandlerService', () => {
  let service: GameOpsHandlerService;
  let mockGameState: jasmine.SpyObj<GameStateFacadeService>;
  let mockPlayerMovesService: jasmine.SpyObj<PlayerMovesService>;
  let mockActionService: jasmine.SpyObj<ActionService>;
  let tileServiceSpy: jasmine.SpyObj<TileService>;

  const mockPlayer1: Player = mockPlayers[0];
  const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);

  const tileMoon1 = gameTile(0, 0, TileType.Moon);
  const tileMoon2 = gameTile(0, 1, TileType.Moon);

  let accessibleTiles: GameTile[] = [];

  beforeEach(() => {

    accessibleTiles = [];

    mockGameState = jasmine.createSpyObj('GameStateFacadeService', [
      'decreaseAction',
      'setActionMode',
      'isOnSpaceShip'
    ]);

    mockPlayerMovesService = jasmine.createSpyObj('PlayerMovesService', [
      'requestMove',
      'handleJump',
      'getAuthoritativeAccessibleTiles',
    ]);

    mockActionService = jasmine.createSpyObj('ActionService', [
      'hasHandledActionRequest',
      'hasAvailableInteraction',
    ]);

    tileServiceSpy = jasmine.createSpyObj('TileService', [
      'isDoorTile',
      'findNeighboringTiles',
      'hasSanctuary',
      'getSanctuaryId'
    ]);


    TestBed.configureTestingModule({
      providers: [
        GameOpsHandlerService,
        { provide: GameStateFacadeService, useValue: mockGameState },
        { provide: PlayerMovesService, useValue: mockPlayerMovesService },
        { provide: ActionService, useValue: mockActionService },
        { provide: TileService, useValue: tileServiceSpy }
      ],
    });
    service = TestBed.inject(GameOpsHandlerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('handleMove', () => {
    const direction: Vec2 = DIRECTIONS.east;
    const playerPosition: Vec2 = { x: 0, y: 0 };

    beforeEach(() => {

      Object.defineProperty(mockGameState, 'myPlayer', {
        get: () => ({ ...mockPlayer1, position: playerPosition }),
        configurable: true
      });
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'roomId', {
        get: () => '123',
        configurable: true
      });
    });

    it('should not handle move if it is not my turn', () => {
      accessibleTiles.push(tileMoon1);
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true
      });

      service.handleMove(direction, accessibleTiles);

      expect(mockPlayerMovesService.requestMove).not.toHaveBeenCalled();
    });

    it('should handle a valid move request', () => {
      mockBoard.tiles = [tileMoon1, tileMoon2] as GameTile[];
      Object.defineProperty(mockGameState, 'currentBoard', {
        get: () => mockBoard,
        configurable: true
      });

      accessibleTiles.push(tileMoon1);

      service.handleMove(direction, accessibleTiles);

      expect(mockPlayerMovesService.requestMove).toHaveBeenCalledWith('123', direction);
    });

    it('should not handle move if player position is undefined', () => {
      accessibleTiles.push(tileMoon1);
      Object.defineProperty(mockGameState, 'myPlayer', {
        get: () => ({ ...mockPlayer1, position: undefined }),
        configurable: true
      });

      service.handleMove(direction, accessibleTiles);

      expect(mockPlayerMovesService.requestMove).not.toHaveBeenCalled();
    });

    it('should not handle move if accessibleTiles is empty', () => {
      service.handleMove(direction, []);

      expect(mockPlayerMovesService.requestMove).not.toHaveBeenCalled();
    });
  });

  describe('handleDebugJump', () => {
    const tileId = 'tile-1-1';

    beforeEach(() => {
      Object.defineProperty(mockGameState, 'isDebugMode', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'roomId', {
        get: () => '123',
        configurable: true
      });
      Object.defineProperty(mockGameState, 'currentBoard', {
        get: () => mockBoard,
        configurable: true
      });
    });

    it('should handle debug jump when myturn and debugMode', () => {
      service.handleDebugJump(tileId);

      expect(mockPlayerMovesService.handleJump).toHaveBeenCalledWith(
        '123',
        tileId,
        mockBoard
      );
    });

    it('should not handle debug jump if debug mode is off', () => {
      Object.defineProperty(mockGameState, 'isDebugMode', {
        get: () => false,
        configurable: true
      });
      service.handleDebugJump(tileId);

      expect(mockPlayerMovesService.handleJump).not.toHaveBeenCalled();
    });

    it('should not handle debug jump if it is not my turn', () => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true
      });

      service.handleDebugJump(tileId);

      expect(mockPlayerMovesService.handleJump).not.toHaveBeenCalled();
    });
  });

  describe('getAccessibleTiles', () => {
    const playerPosition: Vec2 = { x: 0, y: 0 };
    const nMoves = 3;

    beforeEach(() => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'currentPlayer', {
        get: () => ({ ...mockPlayer1, position: playerPosition }),
        configurable: true
      });
      Object.defineProperty(mockGameState, 'currentBoard', {
        get: () => mockBoard,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'movesRemaining', {
        get: () => nMoves,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'bonusMovesRemaining', {
        get: () => SPACESHIP_BONUS,
        configurable: true
      });
    });

    it('should return the server-confirmed accessible tiles', () => {
      accessibleTiles.push(tileMoon1);
      mockPlayerMovesService.getAuthoritativeAccessibleTiles.and.returnValue(accessibleTiles);

      const result = service.getAccessibleTiles();

      expect(mockPlayerMovesService.getAuthoritativeAccessibleTiles).toHaveBeenCalledWith(mockBoard);
      expect(result).toEqual(accessibleTiles);
    });

    it('should return empty array if it is not my turn', () => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true
      });

      const result = service.getAccessibleTiles();

      expect(mockPlayerMovesService.getAuthoritativeAccessibleTiles).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it('should return empty array if player position is undefined', () => {
      Object.defineProperty(mockGameState, 'currentPlayer', {
        get: () => ({ ...mockPlayer1, position: undefined }),
        configurable: true
      });

      const result = service.getAccessibleTiles();

      expect(mockPlayerMovesService.getAuthoritativeAccessibleTiles).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });

  describe('isTileAccessible', () => {
    it('should return true if tile is accessible', () => {
      accessibleTiles.push(tileMoon1);
      expect(service.isTileAccessible(tileMoon1, accessibleTiles)).toBeTrue();
    });

    it('should return false if tile is not accessible', () => {
      accessibleTiles.push(tileMoon2);
      expect(service.isTileAccessible(tileMoon1, accessibleTiles)).toBeFalse();
    });

    it('should return false if accessible tiles list is empty', () => {
      expect(service.isTileAccessible(tileMoon1, [])).toBeFalse();
    });
  });

  describe('handleActionOnTile', () => {
    const nActions = 1;

    beforeEach(() => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'isActionMode', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'nActionsRemaining', {
        get: () => nActions,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'currentPlayer', {
        get: () => mockPlayer1,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'roomId', {
        get: () => '123',
        configurable: true
      });
      Object.defineProperty(mockGameState, 'currentBoard', {
        get: () => mockBoard,
        configurable: true
      });
    });

    it('should wait for the authoritative server result after sending an action', () => {
      mockActionService.hasHandledActionRequest.and.returnValue(true);

      service.handleActionOnTile(tileMoon1);
      expect(mockActionService.hasHandledActionRequest).toHaveBeenCalled();
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should not decrease action if action is not completed', () => {
      mockActionService.hasHandledActionRequest.and.returnValue(false);

      service.handleActionOnTile(tileMoon1);
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should stop action flow when isFlagTransferAttempt is true', () => {
      mockActionService.hasHandledActionRequest.and.returnValue(true);
    
      Object.defineProperty(mockActionService, 'isFlagTransferAttempt', {
        get: () => true,
        configurable: true
      });
    
      service.handleActionOnTile(tileMoon1);
    
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should not handle action if it is not my turn', () => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true
      });

      service.handleActionOnTile(tileMoon1);

      expect(mockActionService.hasHandledActionRequest).not.toHaveBeenCalled();
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should not handle action if action mode is off', () => {
      Object.defineProperty(mockGameState, 'isActionMode', {
        get: () => false,
        configurable: true
      });

      service.handleActionOnTile(tileMoon1);

      expect(mockActionService.hasHandledActionRequest).not.toHaveBeenCalled();
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should not handle action if no actions remaining', () => {
      Object.defineProperty(mockGameState, 'nActionsRemaining', {
        get: () => 0,
        configurable: true
      });

      service.handleActionOnTile(tileMoon1);

      expect(mockActionService.hasHandledActionRequest).not.toHaveBeenCalled();
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });

    it('should not handle action if currentPlayer is undefined', () => {
      Object.defineProperty(mockGameState, 'currentPlayer', {
        get: () => undefined,
        configurable: true
      });

      service.handleActionOnTile(tileMoon1);

      expect(mockActionService.hasHandledActionRequest).not.toHaveBeenCalled();
      expect(mockGameState.decreaseAction).not.toHaveBeenCalled();
      expect(mockGameState.setActionMode).not.toHaveBeenCalled();
    });
  });

  describe('isActionPossible', () => {
    beforeEach(() => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => true,
        configurable: true
      });
      Object.defineProperty(mockGameState, 'nActionsRemaining', {
        get: () => 1,
        configurable: true
      });
    });

    it('should use the server-confirmed interaction availability', () => {
      mockActionService.hasAvailableInteraction.and.returnValue(true);
      expect(service.isActionPossible()).toBeTrue();
    });

    it('should return false when the server reports no interaction', () => {
      mockActionService.hasAvailableInteraction.and.returnValue(false);
      expect(service.isActionPossible()).toBeFalse();
    });

    it('should return false if it is not my turn', () => {
      Object.defineProperty(mockGameState, 'isMyTurn', {
        get: () => false,
        configurable: true
      });

      expect(service.isActionPossible()).toBeFalse();
      expect(mockActionService.hasAvailableInteraction).not.toHaveBeenCalled();
    });

    it('should return false if no actions remaining', () => {
      Object.defineProperty(mockGameState, 'nActionsRemaining', {
        get: () => 0,
        configurable: true
      });

      expect(service.isActionPossible()).toBeFalse();
      expect(mockActionService.hasAvailableInteraction).not.toHaveBeenCalled();
    });
  });

  describe('isWaiting getter', () => {

    it('should return true when actionService.isWaitingForResponse is true', () => {
      Object.defineProperty(mockActionService, 'isWaitingForResponse', {
        value: true,
        writable: true,
      });

      expect(service.isWaiting).toBeTrue();
    });

    it('should return false when actionService.isWaitingForResponse is false', () => {
      Object.defineProperty(mockActionService, 'isWaitingForResponse', {
        value: false,
        writable: true,
      });

      expect(service.isWaiting).toBeFalse();
    });

  });

  it('should set isSanctuaryAction to false if clearSanctuaryAction is called', () => {
    mockActionService.isSanctuaryAction = true;
    service.clearSanctuaryAction();

    expect(service.isSanctuaryAction).toBeFalse();

  });

  it('should not decide sanctuary state locally before the server response', () => {
    const sanctuaryTile = { items: {}, type: TileType.Moon } as GameTile;

    tileServiceSpy.hasSanctuary.and.returnValue(true);

    Object.defineProperty(mockGameState, 'isMyTurn', { get: () => true });
    Object.defineProperty(mockGameState, 'isActionMode', { get: () => true });
    Object.defineProperty(mockGameState, 'nActionsRemaining', { get: () => 1 });
    Object.defineProperty(mockGameState, 'currentPlayer', { get: () => mockPlayer1 });
    Object.defineProperty(mockGameState, 'roomId', { get: () => '123' });
    Object.defineProperty(mockGameState, 'currentBoard', { get: () => mockBoard });

    const previousSanctuaryState = service.isSanctuaryAction;
    service.handleActionOnTile(sanctuaryTile);

    expect(service.isSanctuaryAction).toBe(previousSanctuaryState);
  });

  it('should always use the accessible tiles confirmed by the server', () => {
    Object.defineProperty(mockGameState, 'isMyTurn', { get: () => true });
    Object.defineProperty(mockGameState, 'currentPlayer', { get: () => ({ ...mockPlayer1, position: { x: 0, y: 0 } }) });
    Object.defineProperty(mockGameState, 'currentBoard', { get: () => mockBoard });
    mockPlayerMovesService.getAuthoritativeAccessibleTiles.and.returnValue([tileMoon1]);

    expect(service.getAccessibleTiles()).toEqual([tileMoon1]);
    expect(mockPlayerMovesService.getAuthoritativeAccessibleTiles).toHaveBeenCalled();
  });
});
