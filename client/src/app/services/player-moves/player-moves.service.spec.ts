/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { TILES_COST } from '@app/consts/tile-cost-consts';
import { PlayerMovesService } from './player-moves.service';
import { MovementSocketService } from '@app/services/movement-sockets/movement-socket.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { MOCK_PLAYERS } from '@common/test-utils/mock-players.const.test-utils';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';

const TEST_POS_X = 9;
const TEST_POS_Y = 9;
const TEST_MOVES = 5;
const TEST_MOVE_COUNT = 3;

describe('PlayerMovesService', () => {
  let service: PlayerMovesService;
  let mockMovementSocketService: jasmine.SpyObj<MovementSocketService>;
  let mockTileService: jasmine.SpyObj<TileService>;
  let mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);


  beforeEach(() => {

    mockMovementSocketService = jasmine.createSpyObj('MovementSocketService', ['sendMoveRequest']);
    mockTileService = jasmine.createSpyObj('TileService',
      [
        'getTranslatedPosition',
        'getTileFromPosition',
        'findNeighboringTiles',
        'hasSanctuary',
        'findLinkedTilePosition',
      ]);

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

    TestBed.configureTestingModule({
      providers: [
        { provide: MovementSocketService, useValue: mockMovementSocketService },
        { provide: TileService, useValue: mockTileService },
      ]
    });
    service = TestBed.inject(PlayerMovesService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('handlePlayerMove', () => {
    let currPosition: Vec2;
    let accessibleTiles: GameTile[];
    const roomId = '123';

    beforeEach(() => {
      currPosition = { x: 5, y: 5 };
      accessibleTiles = [
        { position: { x: 5, y: 6 }, type: TileType.Sky, items: [] },
        { position: { x: 6, y: 5 }, type: TileType.Sky, items: [] }
      ];
    });

    it('should handle move to accessible tile', () => {
      const direction = DIRECTIONS.south;
      const newPosition = { x: direction.x + currPosition.x, y: direction.y + currPosition.y };
      const moveType: MoveType = MoveType.ArrowMove;
      const context = {
        currPosition,
        direction,
        accessibleTiles,
        roomId,
        tiles: mockBoard.tiles,
        moveType: MoveType.ArrowMove
      };
      mockTileService.getTranslatedPosition.and.returnValue(newPosition);

      spyOn(service, 'isTileAccessible').and.returnValue(true);
      service.handlePlayerMove(context);

      expect(mockMovementSocketService.sendMoveRequest).toHaveBeenCalledWith(roomId, newPosition, moveType);
    });

    it('should handle move request to inaccessible tile', () => {
      const direction = DIRECTIONS.north;
      const newPosition = { x: direction.x + currPosition.x, y: direction.y + currPosition.y };
      mockTileService.getTranslatedPosition.and.returnValue(newPosition);
      const context = {
        currPosition,
        direction,
        accessibleTiles,
        roomId,
        tiles: mockBoard.tiles,
        moveType: MoveType.ArrowMove
      };
      spyOn(service, 'isTileAccessible').and.returnValue(false);
      service.handlePlayerMove(context);

      expect(mockMovementSocketService.sendMoveRequest).not.toHaveBeenCalled();
    });

    it('teleports when linked tile is free', () => {
      const newPos = { x: 5, y: 6 };
      const linkPos = { x: TEST_POS_X, y: TEST_POS_Y };

      const teleTile = {
        position: newPos,
        type: TileType.Teleportation,
        teleportationData: { sharedId: 'A', pairIndex: 0, overWrittenTile: mockBoard.tiles[0] },
        items: []
      } as GameTile;
      const linkedTile = { position: linkPos, type: TileType.Sky } as GameTile;
      const context = {
        currPosition,
        direction: DIRECTIONS.south,
        accessibleTiles,
        roomId,
        tiles: mockBoard.tiles,
        moveType: MoveType.Teleportation
      };
      mockTileService.getTranslatedPosition.and.returnValue(newPos);
      spyOn(service, 'isTileAccessible').and.returnValue(true);
      mockTileService.getTileFromPosition.and.callFake(p =>
        p.x === newPos.x ? teleTile : p.x === TEST_POS_X ? linkedTile : undefined
      );
      mockTileService.findLinkedTilePosition = jasmine.createSpy().and.returnValue(linkPos);
      mockTileService.isTileOccupied = jasmine.createSpy().and.returnValue(false);
      // eslint-disable-next-line
      spyOn(service as any, 'isTileMoveValid').and.returnValue(true); // Accessing a private method for testing purposes
      service.handlePlayerMove(context);

      expect(mockMovementSocketService.sendMoveRequest).toHaveBeenCalledWith(roomId, linkPos, MoveType.Teleportation);
    });

    it('moves normally when linked tile is occupied', () => {
      const newPos = { x: 5, y: 6 };
      const linkPos = { x: TEST_POS_X, y: TEST_POS_Y };

      const teleTile = {
        position: newPos,
        type: TileType.Teleportation,
        teleportationData: { sharedId: 'A', overWrittenTile: mockBoard.tiles[0] }
      } as GameTile;

      const linkedTile = { position: linkPos, type: TileType.Sky, player: MOCK_PLAYERS.player1 } as GameTile;
      const context = {
        currPosition,
        direction: DIRECTIONS.south,
        accessibleTiles,
        roomId,
        tiles: mockBoard.tiles,
        moveType: MoveType.Teleportation
      };
      mockTileService.getTranslatedPosition.and.returnValue(newPos);
      spyOn(service, 'isTileAccessible').and.returnValue(true);
      mockTileService.getTileFromPosition.and.callFake(p =>
        p.x === newPos.x ? teleTile : p.x === TEST_POS_X ? linkedTile : undefined
      );
      mockTileService.findLinkedTilePosition = jasmine.createSpy().and.returnValue(linkPos);
      mockTileService.isTileOccupied = jasmine.createSpy().and.returnValue(true);

      service.handlePlayerMove(context);

      expect(mockMovementSocketService.sendMoveRequest).toHaveBeenCalledWith(roomId, newPos, MoveType.ArrowMove);
    });
  });

  describe('findAllAccessibleTiles', () => {

    it('should use TILE_COST_RIDE and ignore canStepOnTile when moveType is Riding', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const startTile = board.tiles[0];
      const neighbor = board.tiles[1];

      neighbor.items = [{ type: ObjectType.Shuttle }];

      mockTileService.findNeighboringTiles.and.returnValue([neighbor]);

      const result = service.findAllAccessibleTiles(TEST_MOVES, board, startTile.position, MoveType.Riding);

      expect(result).toContain(neighbor); 
    });

    it('should return empty array when no movesCount left (-Infinity)', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      board.tiles[15].type = TileType.Wall;
      board.tiles[24].type = TileType.ClosedDoor;
      const currPosition: Vec2 = { ...board.tiles[15].position };
      currPosition.x++;

      const result = service.findAllAccessibleTiles(-Infinity, board, currPosition);
      expect(result).toEqual([]);
    });

    it('should return tiles with ice if moves is 0 and ice tile accessible', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Ice);
      const currPosition: Vec2 = { ...board.tiles[55].position };

      const expectedTile = board.tiles.filter(tile => !(tile.position.x === currPosition.x && tile.position.y === currPosition.y));

      const result = service.findAllAccessibleTiles(0, board, currPosition);
      expect(result.length).toEqual(expectedTile.length);
      expect(result).toEqual(jasmine.arrayContaining(expectedTile));
    });

    it('should find accessible neighboring tiles', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);
      board.tiles[23].type = TileType.Wall;
      board.tiles[24].type = TileType.Wall;
      board.tiles[25].type = TileType.Wall;
      board.tiles[33].type = TileType.Wall;
      board.tiles[35].type = TileType.Wall;
      board.tiles[42].type = TileType.Wall;
      board.tiles[45].type = TileType.Wall;
      board.tiles[52].type = TileType.Wall;
      board.tiles[55].type = TileType.Wall;
      board.tiles[62].type = TileType.Wall;
      board.tiles[65].type = TileType.Wall;
      board.tiles[72].type = TileType.Wall;
      board.tiles[73].type = TileType.Wall;
      board.tiles[74].type = TileType.Wall;
      board.tiles[75].type = TileType.Wall;

      board.tiles[54].type = TileType.Ice;

      const currPosition: Vec2 = { ...board.tiles[64].position };


      const movesCount = 2;
      const result = service.findAllAccessibleTiles(movesCount, board, currPosition);

      const expectedTiles: GameTile[] =
        [
          board.tiles[34],
          board.tiles[43],
          board.tiles[44],
          board.tiles[53],
          board.tiles[54],
          board.tiles[63],
        ];

      expect(result.length).toBe(expectedTiles.length);
      expect(result).toEqual(jasmine.arrayContaining(expectedTiles));
    });

    it('should not return tiles with players as accessible tiles', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      board.tiles[15].type = TileType.Wall;
      board.tiles[24].type = TileType.ClosedDoor;
      const currPosition: Vec2 = { ...board.tiles[15].position };
      currPosition.x++;

      board.tiles[35].player = { ...MOCK_PLAYERS.player1 };

      const movesCount = 2;
      const result = service.findAllAccessibleTiles(movesCount, board, currPosition);

      expect(result).not.toContain(board.tiles[35]);
    });

    it('should not return tiles that have a higher move cost than moves left', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      board.tiles[15].type = TileType.Wall;
      board.tiles[24].type = TileType.ClosedDoor;
      const currPosition: Vec2 = { x: 6, y: 4 };

      const movesCount = 0;
      const result = service.findAllAccessibleTiles(movesCount, board, currPosition);

      expect(result.length).toBe(0);
    });

    it('should include tiles accessible from the linked teleportation tile when an adjacent tile is teleportation', () => {
      const board: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      const PLAYER_TILE_INDEX = 40;
      const TP_NEIGHBOR_INDEX = 41;
      const LINKED_TP_INDEX = 10;
      const REACHABLE_FROM_LINKED_TP_INDEX = 11;

      const currPosition: Vec2 = { ...board.tiles[PLAYER_TILE_INDEX].position };

      const tpNeighbor = board.tiles[TP_NEIGHBOR_INDEX];
      tpNeighbor.type = TileType.Teleportation;
      tpNeighbor.teleportationData = {
        sharedId: 'A',
        pairIndex: 1,
        overWrittenTile: board.tiles[0]
      };

      const linkedTp = board.tiles[LINKED_TP_INDEX];
      linkedTp.type = TileType.Teleportation;
      linkedTp.teleportationData = {
        sharedId: 'A',
        pairIndex: 2,
        overWrittenTile: board.tiles[5]
      };

      const reachableFromLinked = board.tiles[REACHABLE_FROM_LINKED_TP_INDEX];

      mockTileService.findLinkedTilePosition.and.callFake((tile: GameTile) => {
        if (tile === tpNeighbor) return linkedTp.position;
        if (tile === linkedTp) return tpNeighbor.position;
        return undefined;
      });

      const movesCount = 3;
      const result = service.findAllAccessibleTiles(movesCount, board, currPosition, MoveType.ArrowMove);

      expect(result).toContain(tpNeighbor);
      expect(result).toContain(linkedTp);
      expect(result).toContain(reachableFromLinked);
    });

  });

  describe('isTileAccessible', () => {
    let accessibleTiles: GameTile[];

    beforeEach(() => {
      accessibleTiles = [
        { position: { x: 1, y: 1 }, type: TileType.Sky, items: [] },
        { position: { x: 2, y: 2 }, type: TileType.Sky, items: [] }
      ];
    });

    it('should return true for accessible tile', () => {
      const tilePosition = { x: 1, y: 1 };
      mockTileService.getTileFromPosition.and.returnValue(accessibleTiles[0]);
      const result = service.isTileAccessible(accessibleTiles, tilePosition);

      expect(result).toBe(true);
    });

    it('should return false for non-accessible tile', () => {
      const tilePosition = { x: 5, y: 5 };

      const result = service.isTileAccessible(accessibleTiles, tilePosition);

      expect(result).toBe(false);
    });

    it('should return false for empty accessible tiles array', () => {
      const tilePosition = { x: 1, y: 1 };

      const result = service.isTileAccessible([], tilePosition);

      expect(result).toBe(false);
    });
  });

  describe('getMoveCountAfterMove', () => {
    let board: GameTile[];

    beforeEach(() => {
      board = [
        { position: { x: 1, y: 1 }, type: TileType.Sky, items: [] },
        { position: { x: 2, y: 2 }, type: TileType.Ice, items: [] }
      ];
    });

    it('should calculate remaining moves', () => {
      const currMoveCount = 5;
      const tilePosition = { x: 2, y: 2 };

      mockTileService.getTileFromPosition.and.returnValue(board[1]);

      const result = service.getMoveCountAfterMove(currMoveCount, tilePosition, board, MoveType.ArrowMove);

      expect(result).toBe(currMoveCount - TILES_COST[TileType.Ice]);
    });

    it('should return -Infinity for non-existent tile', () => {
      const currMoveCount = 5;
      const tilePosition = { x: 10, y: 10 };

      mockTileService.getTileFromPosition.and.returnValue(undefined);
      const result = service.getMoveCountAfterMove(currMoveCount, tilePosition, board, MoveType.ArrowMove);

      expect(result).toBe(-Infinity);
    });
  });
  describe('handleJump', () => {


    beforeEach(() => {
      mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
    });

    it('should extract position from tileId and send move request when valid', () => {

      const privateService = service as unknown as { isTileMoveValid: jasmine.Spy };
      spyOn(privateService, 'isTileMoveValid').and.returnValue(true);


      mockTileService.getTileFromPosition.and.returnValue({ position: { x: 3, y: 5 }, type: TileType.Sky, items: [] });

      service.handleJump('room1', 'tile-3-5', mockBoard);

      expect(mockTileService.getTileFromPosition)
        .toHaveBeenCalledWith({ x: 3, y: 5 }, mockBoard.tiles);
      expect(service['isTileMoveValid']).toHaveBeenCalled();
      expect(mockMovementSocketService.sendMoveRequest)
        .toHaveBeenCalledWith('room1', { x: 3, y: 5 }, MoveType.DebugJump);
    });

    it('should not send move request if tile is invalid (isTileMoveValid returns false)', () => {
      mockTileService.getTileFromPosition.and.returnValue({ position: { x: 3, y: 4 }, type: TileType.Wall, items: [] });

      service.handleJump('room1', 'tile-3-5', mockBoard);

      expect(mockMovementSocketService.sendMoveRequest).not.toHaveBeenCalled();
    });
    it('should not send move request if tile has an item', () => {
      const tileWithItem = {
        position: { x: 2, y: 3 },
        type: TileType.Sky,
        items: [{ id: 'item1', type: {} as ObjectType }]
      };
      mockTileService.getTileFromPosition.and.returnValue(tileWithItem);
      const privateService = service as unknown as { isTileMoveValid: jasmine.Spy };
      spyOn(privateService, 'isTileMoveValid').and.returnValue(true);

      service.handleJump('room1', 'tile-2-3', mockBoard);

      expect(mockMovementSocketService.sendMoveRequest).not.toHaveBeenCalled();
    });

    it('should not send move request if tile is undefined', () => {
      mockTileService.getTileFromPosition.and.returnValue(undefined);

      service.handleJump('room1', 'tile-3-5', mockBoard);

      expect(mockMovementSocketService.sendMoveRequest).not.toHaveBeenCalled();
    });
  });

  describe('canStepOnTile', () => {
    let tileWithShuttle: GameTile;
    let tileValid: GameTile;

    beforeEach(() => {
      tileWithShuttle = {
        position: { x: 1, y: 1 },
        type: TileType.Sky,
        items: [{ type: ObjectType.Shuttle }],
      } as GameTile;

      tileValid = {
        position: { x: 1, y: 1 },
        type: TileType.Sky,
        items: [],
      } as GameTile;

      mockTileService.hasSanctuary.and.returnValue(false);
    });

    it('should return false when stepping on a Shuttle tile without BoardedSpaceship moveType', () => {
      const privateService = service as unknown as { canStepOnTile: (t: GameTile, mt?: MoveType) => boolean };

      const result = privateService.canStepOnTile(tileWithShuttle, MoveType.ArrowMove);

      expect(result).toBeFalse();
    });

    it('should return true when stepping on a Shuttle tile with BoardedSpaceship moveType', () => {
      const privateService = service as unknown as { canStepOnTile: (t: GameTile, mt?: MoveType) => boolean };

      const result = privateService.canStepOnTile(tileWithShuttle, MoveType.BoardedSpaceship);

      expect(result).toBeTrue();
    });

    it('should return true when tile has no Shuttle and is valid', () => {
      const privateService = service as unknown as { canStepOnTile: (t: GameTile, mt?: MoveType) => boolean };

      const result = privateService.canStepOnTile(tileValid, MoveType.ArrowMove);

      expect(result).toBeTrue();
    });
  });

  it('should use TILES_COST and apply canStepOnTile when not Riding', () => {
    const board = makeGameBoard(BoardSize.Small, TileType.Sky);

    const startTile = board.tiles[0];
    const neighbor = board.tiles[1];

    neighbor.items = [{ type: ObjectType.Shuttle }];

    mockTileService.findNeighboringTiles.and.returnValue([neighbor]);

    const result = service.findAllAccessibleTiles(TEST_MOVES, board, startTile.position, MoveType.ArrowMove);

    expect(result).not.toContain(neighbor); 
  });

  it('should not add a tile twice to accessibleTiles', () => {
    const board = makeGameBoard(BoardSize.Small, TileType.Sky);

    const startTile = board.tiles[0];
    mockTileService.findNeighboringTiles.and.returnValue([]);

    const result = service.findAllAccessibleTiles(TEST_MOVE_COUNT, board, startTile.position);

    const occurrences = result.filter(t => t === startTile).length;
    expect(occurrences).toBe(0);
  });

  it('should not revisit a tile if visitedTileCost >= nMoves', () => {
    const board = makeGameBoard(BoardSize.Small, TileType.Sky);

    const startTile = board.tiles[0];
    const neighbor = board.tiles[1];

    mockTileService.findNeighboringTiles.and.returnValue([neighbor]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required to spy on a private method in a test
    const spyDfs = spyOn<any>(service, 'dfsTiles').and.callThrough();

    service.findAllAccessibleTiles(1, board, startTile.position);

    const visitedTiles = new Map<string, number>();
    visitedTiles.set(`${neighbor.position.x},${neighbor.position.y}`, 1);

    const context = {
      tile: neighbor,
      nMoves: 1,
      board,
      visitedTiles,
      accessibleTiles: [],
      moveType: MoveType.ArrowMove
    };
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Required to spy on a private method in a test
    (service as any).dfsTiles(context);

    expect(spyDfs.calls.count()).toBeLessThan(TEST_MOVE_COUNT);
  });
});
