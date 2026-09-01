/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { CombatService } from '@app/services/combat/combat.service';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { ActionService } from './action.service';
import { MoveType } from '@common/enums/move-type.enum';

describe('ActionService', () => {
  let service: ActionService;
  let mockTileService: jasmine.SpyObj<TileService>;
  let mockActionSocket: jasmine.SpyObj<ActionSocketService>;
  let mockCombatService: jasmine.SpyObj<CombatService>;

  beforeEach(() => {

    mockTileService = jasmine.createSpyObj('TileService',
      [
        'isTileNeighbor',
        'isDoorTile',
        'findNeighboringTiles',
        'getTileFromPosition',
        'getTranslatedPosition',
        'hasSpaceShip',
        'hasSanctuary',
        'isSanctuaryNeighborTransitive'
      ]
    );

    mockActionSocket = jasmine.createSpyObj('ActionSocketService',
      [
        'sendToggleDoor',
        'sendFlagTransferRequest',
        'sendBoardSpaceship',
        'sendFlagTransferRequest',
        'sendSanctuaryAction',
        'sendUnBoardSpaceship',
      ]
    );

    mockCombatService = jasmine.createSpyObj('CombatService',
      [
        'startCombat',
        'cannotStartCombat'
      ]
    );

    mockTileService.isTileNeighbor.and.callFake((firstTilePosition: Vec2, secondTilePosition: Vec2) => {
      const distanceX = Math.abs(firstTilePosition.x - secondTilePosition.x);
      const distanceY = Math.abs(firstTilePosition.y - secondTilePosition.y);
      return (distanceX === 1 && distanceY === 0) || (distanceX === 0 && distanceY === 1);
    });

    mockTileService.isDoorTile.and.callFake((tileType: TileType) => {
      return tileType === TileType.OpenedDoor || tileType === TileType.ClosedDoor;
    });

    mockTileService.getTileFromPosition.and.callFake((position: Vec2, tiles: GameTile[]) => {
      return tiles.find(t => t.position.x === position.x && t.position.y === position.y);
    });

    mockTileService.getTranslatedPosition.and.callFake((currPosition: Vec2, direction: Vec2) => {
      return {
        x: currPosition.x + direction.x,
        y: currPosition.y + direction.y
      };
    });

    mockTileService.findNeighboringTiles.and.callFake((currPosition: Vec2, board: GameBoard) => {
      const neighborTiles: GameTile[] = [];

      for (const direction of Object.values(DIRECTIONS)) {
        const tilePosition = mockTileService.getTranslatedPosition(currPosition, direction);
        const tile = mockTileService.getTileFromPosition(tilePosition, board.tiles);
        if (tile) neighborTiles.push(tile);
      }

      return neighborTiles;
    });

    mockCombatService.startCombat.and.returnValue();
    mockActionSocket.sendToggleDoor.and.returnValue();

    TestBed.configureTestingModule({
      providers: [
        { provide: TileService, useValue: mockTileService },
        { provide: ActionSocketService, useValue: mockActionSocket },
        { provide: CombatService, useValue: mockCombatService },
      ]
    });
    service = TestBed.inject(ActionService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });


  describe('hasHandledActionRequest', () => {
    it('should set isSanctuaryAction and sanctuaryType when tile contains a sanctuary item', () => {
      const roomId = '123';

      const currPlayer: Player = structuredClone(mockPlayers[0]);
      currPlayer.position = { x: 0, y: 1 };

      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const sanctuaryTile = board.tiles[0];
      sanctuaryTile.items.push({ type: ObjectType.FightSanctuary, sanctuaryId: '123' });
      mockTileService.hasSanctuary.and.returnValue(true);
      mockTileService.isSanctuaryNeighborTransitive.and.returnValue(true);

      const result = service.hasHandledActionRequest({
        roomId,
        currPlayer,
        tile: sanctuaryTile,
        board,
        gameMode: GameType.Classic,
      } as ActionRequestContext);

      expect(result).toBeTrue();
      expect(service.isSanctuaryAction).toBeTrue();
      expect(service.sanctuaryType).toBe(ObjectType.FightSanctuary);
      expect(mockCombatService.startCombat).not.toHaveBeenCalled();
      expect(mockActionSocket.sendToggleDoor).not.toHaveBeenCalled();
      expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
    });

    it('should return true and call startCombat if the targetTile has a player', () => {
      const roomId = '123';
      const currPlayer: Player = structuredClone(mockPlayers[0]);
      currPlayer.position = { x: 0, y: 1 };
      const tilePlayer: Player = structuredClone(mockPlayers[1]);
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      mockBoard.tiles[0].player = structuredClone(tilePlayer);

      const enemyPlayer: Player = structuredClone(mockPlayers[1]);
      enemyPlayer.position = { x: 0, y: 0 };

      mockBoard.tiles[0].player = enemyPlayer;
      const mockTile = mockBoard.tiles[0];

      currPlayer.position = { x: 0, y: 1 };

      const hasHandledRequest = service.hasHandledActionRequest(
        { roomId, currPlayer, tile: mockTile, board: mockBoard, gameMode: GameType.Classic } as ActionRequestContext
      );


      expect(hasHandledRequest).toBeTrue();
      expect(mockCombatService.startCombat).toHaveBeenCalledWith(
        roomId,
        currPlayer,
        enemyPlayer,
        mockBoard
      );
    });

    it('should return true and call sendToggleDoor if the targetTile has no player and is a door', () => {
      const roomId = '123';
      const currPlayer: Player = structuredClone(mockPlayers[0]);
      currPlayer.position = { x: 0, y: 1 };
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      mockBoard.tiles[0].type = TileType.OpenedDoor;
      const mockTile = mockBoard.tiles[0];

      const hasHandledRequest = service.hasHandledActionRequest({
        roomId, currPlayer, tile: mockTile, board: mockBoard,
        gameMode: GameType.Classic
      } as ActionRequestContext);

      expect(hasHandledRequest).toBeTrue();
      expect(mockActionSocket.sendToggleDoor).toHaveBeenCalledWith(
        mockTile.position,
        roomId,
        mockTile.type,
      );
    });

    it('should return false if currPlayer position is undefined', () => {
      const roomId = '123';
      const currPlayer: Player = structuredClone(mockPlayers[0]);

      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockTile = mockBoard.tiles[0];

      const hasHandledRequest = service.hasHandledActionRequest({
        roomId, currPlayer,
        tile: mockTile, board: mockBoard, gameMode: GameType.Classic
      } as ActionRequestContext);
      expect(hasHandledRequest).toBeFalse();
    });

    it('should return false if given tile is not a neighbor to currentPlayer', () => {
      const roomId = '123';
      const currPlayer: Player = structuredClone(mockPlayers[0]);
      currPlayer.position = { x: 5, y: 7 };

      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockTile = mockBoard.tiles[0];

      const hasHandledRequest = service.hasHandledActionRequest({
        roomId, currPlayer,
        tile: mockTile, board: mockBoard, gameMode: GameType.Classic
      } as ActionRequestContext);
      expect(hasHandledRequest).toBeFalse();
    });

    it('should return false if the tile is not a door and does not have a player', () => {
      const roomId = '123';
      const currPlayer: Player = structuredClone(mockPlayers[0]);
      currPlayer.position = { x: 0, y: 1 };

      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const mockTile = mockBoard.tiles[0];

      const hasHandledRequest = service.hasHandledActionRequest({ roomId, currPlayer, tile: mockTile, board: mockBoard } as ActionRequestContext);
      expect(hasHandledRequest).toBeFalse();
    });


  });

  describe('hasActionableNeighbor', () => {
    it('should return true if there is a tile with a door around a position on the board', () => {
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      mockBoard.tiles[0].type = TileType.ClosedDoor;

      const position: Vec2 = { x: 0, y: 1 };

      const result = service.hasActionableNeighbor(mockBoard, position, true);
      expect(result).toBeTrue();
    });

    it('should return true if there is a tile with a player around a position on the board', () => {
      const mockPlayer: Player = structuredClone(mockPlayers[0]);
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      mockPlayer.position = structuredClone(mockBoard.tiles[0].position);
      mockBoard.tiles[0].player = structuredClone(mockPlayer);

      const position: Vec2 = { x: 0, y: 1 };

      const result = service.hasActionableNeighbor(mockBoard, position, true);
      expect(result).toBeTrue();
    });


  });

  it('should return false when in CTF mode and same team but one player has no characterName', () => {
    mockActionSocket.sendFlagTransferRequest = jasmine.createSpy();

    const roomId = '123';
    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = { x: 0, y: 1 };
    currPlayer.character.characterName = null;

    const target: Player = structuredClone(mockPlayers[1]);
    target.position = { x: 0, y: 0 };
    target.character.characterName = 'Bob';

    const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
    board.tiles[0].player = target;
    const tile = board.tiles[0];

    const teams = [
      { name: 'TeamA', members: [currPlayer, target] }
    ] as unknown as TeamInfo[];

    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile,
      board,
      isOnSpaceShip: false,
      gameMode: GameType.Ctf,
      teams
    });

    expect(result).toBeFalse();
    expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
    expect(mockCombatService.startCombat).not.toHaveBeenCalled();
  });

  it('should start combat when in CTF mode but target is in a different team', () => {
    const roomId = '123';
    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = { x: 0, y: 1 };
    currPlayer.character.characterName = 'Alice';

    const target: Player = structuredClone(mockPlayers[1]);
    target.position = { x: 0, y: 0 };
    target.character.characterName = 'Charlie';

    const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
    board.tiles[0].player = target;
    const tile = board.tiles[0];

    const teams = [
      { name: 'TeamA', members: [currPlayer] },
      { name: 'TeamB', members: [target] }
    ] as unknown as TeamInfo[];

    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile,
      board,
      isOnSpaceShip: false,
      gameMode: GameType.Ctf,
      teams
    });

    expect(result).toBeTrue();
    expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
    expect(mockCombatService.startCombat).toHaveBeenCalled();
  });

  it('should not trigger CTF logic when tile has no player (CTF mode)', () => {
    const roomId = '123';
    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = { x: 0, y: 1 };

    const board = makeGameBoard(BoardSize.Small, TileType.Sky);
    const tile = board.tiles[0];

    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile,
      board,
      isOnSpaceShip: false,
      gameMode: GameType.Ctf,
      teams: []
    });

    expect(result).toBeFalse();
    expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
    expect(mockCombatService.startCombat).not.toHaveBeenCalled();
  });


  describe('isTileActionable (private)', () => {
    it('should return true for a door tile', () => {
      mockTileService.isDoorTile.and.returnValue(true);

      const tile = { type: TileType.OpenedDoor, player: null } as unknown as GameTile;
      const result = (service as ActionService)['isTileActionable'](tile);

      expect(result).toBeTrue();
    });

    it('should return true for a tile with a player', () => {
      mockTileService.isDoorTile.and.returnValue(false);

      const tile = { type: TileType.Sky, player: { name: 'Bob' } } as unknown as GameTile;
      const result = (service as ActionService)['isTileActionable'](tile);

      expect(result).toBeTrue();
    });

    it('should return false for a tile that is neither door nor has a player', () => {
      mockTileService.isDoorTile.and.returnValue(false);

      const tile = { type: TileType.Sky, player: null } as unknown as GameTile;
      const result = (service as ActionService)['isTileActionable'](tile);

      expect(result).toBeFalsy();
    });
  });

  it('should return false and NOT start combat when cannotStartCombat returns true', () => {
    const roomId = '123';

    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = { x: 0, y: 1 };

    const targetPlayer: Player = structuredClone(mockPlayers[1]);
    targetPlayer.position = { x: 0, y: 0 };

    const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
    board.tiles[0].player = targetPlayer;
    const tile = board.tiles[0];

    mockCombatService.cannotStartCombat.and.returnValue(true);

    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile,
      board,
      gameMode: GameType.Classic,
    } as ActionRequestContext);

    expect(result).toBeFalse();
    expect(mockCombatService.startCombat).not.toHaveBeenCalled();
    expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
  });

  it('should return false immediately when currPlayer.position is undefined', () => {
    const roomId = '123';

    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = undefined;

    const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
    const tile = board.tiles[0];

    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile,
      board,
      gameMode: GameType.Classic
    } as ActionRequestContext);

    expect(result).toBeFalse();
    expect(mockTileService.isTileNeighbor).not.toHaveBeenCalled();
    expect(mockTileService.isDoorTile).not.toHaveBeenCalled();
    expect(mockCombatService.startCombat).not.toHaveBeenCalled();
    expect(mockActionSocket.sendToggleDoor).not.toHaveBeenCalled();
    expect(mockActionSocket.sendFlagTransferRequest).not.toHaveBeenCalled();
  });

  it('should return true when a neighbor tile is not actionable but has a sanctuary (isOnSpaceShip = false)', () => {
    const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
    const position: Vec2 = { x: 0, y: 1 };
  
    const neighborTile = board.tiles[0];
    mockTileService.hasSanctuary.and.callFake((tile: GameTile) => tile === neighborTile);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private method for coverage
    spyOn(service as any, 'isTileActionable').and.returnValue(false);
  
    const result = service.hasActionableNeighbor(board, position, false);
  
    expect(result).toBeTrue();
  });

  it('should sendBoardSpaceship and return true when tile has spaceship and player is not on spaceship', () => {
    const roomId = 'R1';
  
    const tile: GameTile = {
      type: TileType.Sky,
      position: { x: 2, y: 2 },
      items: [],
      player: undefined
    };
  
    mockTileService.hasSpaceShip.and.returnValue(true);
  
    const context = {
      roomId,
      tile,
      isOnSpaceShip: false
    } as unknown as ActionRequestContext;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private method for test coverage
    const result = (service as any).handleBoardSpaceship(context);
  
    expect(result).toBeTrue();
    expect(mockActionSocket.sendBoardSpaceship).toHaveBeenCalledWith(
      roomId,
      tile.position,
      MoveType.BoardedSpaceship
    );
  });

  it('should sendUnBoardSpaceship and return true when on spaceship and tile is actionable', () => {
    const roomId = 'ROOM1';

    const tile: GameTile = {
      type: TileType.Sky,
      position: { x: 4, y: 4 },
      items: [],
      player: undefined
    };

    const context = {
      roomId,
      tile,
      isOnSpaceShip: true
    } as unknown as ActionRequestContext;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- spying on private method for coverage
    spyOn<any>(service, 'isActionableIfOnSpaceShip').and.returnValue(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- calling private method for coverage
    const result = (service as any).handleUnboardSpaceship(context);

    expect(result).toBeTrue();
    expect(mockActionSocket.sendUnBoardSpaceship).toHaveBeenCalledWith(
      roomId,
      tile.position,
      MoveType.UnboardSpaceship
    );
  });


  it('should sendFlagTransferRequest and return true when both players are same team in CTF mode', () => {
    const roomId = 'ROOM1';
  
    const currPlayer: Player = structuredClone(mockPlayers[0]);
    currPlayer.position = { x: 0, y: 1 };
    currPlayer.character.characterName = 'Alice';
  
    const targetPlayer: Player = structuredClone(mockPlayers[1]);
    targetPlayer.position = { x: 0, y: 0 };
    targetPlayer.character.characterName = 'Bob';
  
    const board = makeGameBoard(BoardSize.Small, TileType.Sky);
    board.tiles[0].player = targetPlayer;
  
    const teams = [
      { name: 'TeamA', members: [currPlayer, targetPlayer] }
    ] as unknown as TeamInfo[];
  
    const result = service.hasHandledActionRequest({
      roomId,
      currPlayer,
      tile: board.tiles[0],
      board,
      isOnSpaceShip: false,
      gameMode: GameType.Ctf,
      teams
    });
  
    expect(result).toBeTrue();
    expect(service.isWaitingForResponse).toBeTrue();
  
    expect(mockActionSocket.sendFlagTransferRequest).toHaveBeenCalledWith(
      roomId,
      'Alice',
      'Bob'
    );
  });

  it('should return false in handleBoardSpaceship when isOnSpaceShip is true', () => {
    const roomId = 'R1';
  
    const tile: GameTile = {
      type: TileType.Sky,
      position: { x: 1, y: 1 },
      items: [],
      player: undefined
    };
  
    const context = {
      roomId,
      tile,
      isOnSpaceShip: true
    } as unknown as ActionRequestContext;
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private method for test coverage
    const result = (service as any).handleBoardSpaceship(context);
  
    expect(result).toBeFalse();
    expect(mockActionSocket.sendBoardSpaceship).not.toHaveBeenCalled();
  });

  it('should return false in isActionableIfOnSpaceShip when tile is null', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private method for test coverage
    const result = (service as any).isActionableIfOnSpaceShip(null);
  
    expect(result).toBeFalse();
  });

  it('should return false in isActionableIfOnSpaceShip when tile has sanctuary', () => {
    const tile: GameTile = {
      type: TileType.Sky,
      position: { x: 0, y: 0 },
      items: [],
      player: undefined
    };
  
    mockTileService.hasSanctuary.and.returnValue(true);
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private method for test coverage
    const result = (service as any).isActionableIfOnSpaceShip(tile);
  
    expect(result).toBeFalse();
  });

  it('should return false in handleUnboardSpaceship when tile is not actionable', () => {
    const roomId = 'R1';
  
    const tile: GameTile = {
      type: TileType.Sky,
      position: { x: 2, y: 2 },
      items: [],
      player: undefined
    };
  
    const context = {
      roomId,
      tile,
      isOnSpaceShip: true
    } as unknown as ActionRequestContext;
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- spying on private method for coverage
    spyOn<any>(service, 'isActionableIfOnSpaceShip').and.returnValue(false);
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- calling private method for coverage
    const result = (service as any).handleUnboardSpaceship(context);
  
    expect(result).toBeFalse();
    expect(mockActionSocket.sendUnBoardSpaceship).not.toHaveBeenCalled();
  });
  
});
