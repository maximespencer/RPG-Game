/* eslint-disable max-lines -- This test file is intentionally long to ensure complete coverage */
import { TestBed } from '@angular/core/testing';
import { TILES_COST } from '@app/consts/tile-cost-consts';
import { TILE_DESCRIPTIONS } from '@app/consts/tile-description.consts';
import { TILE_IMAGES_PATH } from '@app/utils/tile-image-paths';
import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { gameTile, tile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { TileService } from './tile.service';

const TEST_POS_X = 9;
const TEST_POS_Y = 9;

describe('TileService', () => {
  let service: TileService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(TileService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return path to tile image', () => {
    const mockTile: Tile = tile(1, 1, TileType.Ice);

    const imagePath: string = service.getTileImage(mockTile);

    expect(imagePath).toBe(TILE_IMAGES_PATH[TileType.Ice]);
  });

  it('should return tile description', () => {
    const mockTile: Tile = tile(1, 1, TileType.OpenedDoor);

    const tileDescription: string = service.getTileDescription(mockTile);

    expect(tileDescription).toBe(TILE_DESCRIPTIONS[TileType.OpenedDoor]);

  });

  it('should return a tile cost', () => {
    const mockTile: Tile = tile(1, 1, TileType.Teleportation);

    const tileCost: number = service.getTileCost(mockTile);

    expect(tileCost).toBe(TILES_COST[TileType.Teleportation]);
  });

  it('should return avatar image url if a tile has a player', () => {
    const mockTile: GameTile = gameTile(1, 1, TileType.Sky);
    mockTile.player = structuredClone(mockPlayers[0]);

    const avatarUrl = service.getAvatarUrl(mockTile);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    expect(avatarUrl).toBe(mockPlayers[0].character.avatarSelected!.avatar);
  });

  it('should return an empty string if the avatar image url is undefined', () => {
    const mockTile: GameTile = gameTile(1, 1, TileType.Sky);

    const avatarUrl = service.getAvatarUrl(mockTile);
    expect(avatarUrl).toBe('');
  });

  it('should return true for door tiles (OpenedDoor or ClosedDoor)', () => {
    expect(service.isDoorTile(TileType.OpenedDoor)).toBeTrue();
    expect(service.isDoorTile(TileType.ClosedDoor)).toBeTrue();
  });

  it('should return false for non-door tiles', () => {
    expect(service.isDoorTile(TileType.Wall)).toBeFalse();
  });

  it('should return true for horizontally adjacent tiles', () => {
    const pos1: Vec2 = { x: 1, y: 1 };
    const pos2: Vec2 = { x: 2, y: 1 };
    expect(service.isTileNeighbor(pos1, pos2)).toBeTrue();
  });

  it('should return true for vertically adjacent tiles', () => {
    const pos1: Vec2 = { x: 3, y: 4 };
    const pos2: Vec2 = { x: 3, y: 5 };
    expect(service.isTileNeighbor(pos1, pos2)).toBeTrue();
  });

  it('should return false for diagonal tiles', () => {
    const pos1: Vec2 = { x: 1, y: 1 };
    const pos2: Vec2 = { x: 2, y: 2 };
    expect(service.isTileNeighbor(pos1, pos2)).toBeFalse();
  });

  it('should return false for distant tiles', () => {
    const pos1: Vec2 = { x: 0, y: 0 };
    const pos2: Vec2 = { x: 5, y: 5 };
    expect(service.isTileNeighbor(pos1, pos2)).toBeFalse();
  });

  describe('findNeighboringTiles', () => {

    it('should return 4 neighbors for a center tile', () => {
      const currPosition: Vec2 = { x: 1, y: 1 };
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      const neighbors = service.findNeighboringTiles(currPosition, mockBoard);

      const expectedTilePositions = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];

      expect(neighbors.length).toBe(expectedTilePositions.length);
      const neighborPositions = neighbors.map(foundTile => foundTile.position);

      expect(neighborPositions).toEqual(jasmine.arrayContaining(expectedTilePositions));
    });

    it('should return 2 neighbors for a corner tile', () => {
      const currPosition: Vec2 = { x: 0, y: 0 };
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      const neighbors = service.findNeighboringTiles(currPosition, mockBoard);
      const expectedTilePositions = [{ x: 1, y: 0 }, { x: 0, y: 1 }];

      expect(neighbors.length).toBe(expectedTilePositions.length);
      const neighborPositions = neighbors.map(foundTile => foundTile.position);

      expect(neighborPositions).toEqual(jasmine.arrayContaining(expectedTilePositions));
    });
  });

  describe('findLinkedTilePosition', () => {

    it('should return undefined if currTile has no teleportationData', () => {
      const currTile: GameTile = {
        position: { x: TEST_POS_X, y: TEST_POS_Y },
        type: TileType.Sky,
        items: [],
        player: undefined,
        teleportationData: undefined
      };

      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

      const result = service.findLinkedTilePosition(currTile, mockBoard.tiles);

      expect(result).toBeUndefined();
    });

    it('should return undefined if no paired tile with same id exists', () => {
      const fakePrevTile: GameTile = gameTile(TEST_POS_X, TEST_POS_Y, TileType.Sky);

      const currTile: GameTile = {
        position: { x: 1, y: 1 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: 'A', overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const otherTile: GameTile = {
        position: { x: 3, y: 3 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: 'B', overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const tiles = [currTile, otherTile];

      const result = service.findLinkedTilePosition(currTile, tiles);

      expect(result).toBeUndefined();
    });

    it('should return the position of the paired teleportation tile', () => {
      const fakePrevTile: GameTile = gameTile(TEST_POS_X, TEST_POS_Y, TileType.Sky);

      const currTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: 'TP1', overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const pairedTile: GameTile = {
        position: { x: 7, y: 7 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: 'TP1', overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const tiles = [currTile, pairedTile];

      const result = service.findLinkedTilePosition(currTile, tiles);

      expect(result).toEqual(pairedTile.position);
    });

    it('should ignore the current tile and return only the OTHER tile with the same id', () => {
      const fakePrevTile: GameTile = gameTile(TEST_POS_X, TEST_POS_Y, TileType.Sky);
      const teleportationId = 'X99';

      const currTile: GameTile = {
        position: { x: 0, y: 0 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: teleportationId, overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const pairedTile: GameTile = {
        position: { x: 5, y: 5 },
        type: TileType.Teleportation,
        items: [],
        player: undefined,
        teleportationData: { sharedId: teleportationId, overWrittenTile: fakePrevTile, pairIndex: 0 }
      };

      const tiles = [currTile, pairedTile];

      const result = service.findLinkedTilePosition(currTile, tiles);

      expect(result).toEqual({ x: 5, y: 5 });
      expect(result).not.toEqual(currTile.position);
    });

  });

  it('should return true if tile is occupied by a player', () => {
    const mockTile: GameTile = {
      position: { x: 1, y: 1 },
      type: TileType.Sky,
      items: [],
      player: structuredClone(mockPlayers[0]),
    };

    expect(service.isTileOccupied(mockTile)).toBeTrue();
  });

  it('should return true if tile is occupied by an item', () => {
    const mockTile: GameTile = {
      position: { x: 2, y: 2 },
      type: TileType.Sky,
      items: [{ type: {} as ObjectType }],
      player: undefined,
    };

    expect(service.isTileOccupied(mockTile)).toBeTrue();
  });

  it('should return false if tile has no item and no player', () => {
    const mockTile: GameTile = {
      position: { x: 3, y: 3 },
      type: TileType.Sky,
      items: [],
      player: undefined,
    };

    expect(service.isTileOccupied(mockTile)).toBeFalse();
  });

  describe('getTranslatedPosition', () => {
    it('should translate position correctly with direction', () => {
      const currPosition: Vec2 = { x: 2, y: 3 };
      const direction: Vec2 = { x: 1, y: 2 };

      const result = service.getTranslatedPosition(currPosition, direction);

      const expectedAbscissa = currPosition.x + direction.x;
      const expectedOrdinate = currPosition.y + direction.y;

      expect(result).toEqual({ x: expectedAbscissa, y: expectedOrdinate });
    });
  });

  describe('getTileFromPosition', () => {
    it('should return a tile in an array from its position', () => {
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const currPosition: Vec2 = { x: 0, y: 0 };

      const foundTile = service.getTileFromPosition(currPosition, mockBoard.tiles);
      expect(foundTile).toBe(mockBoard.tiles[0]);
    });
    it('should return undefined if no tile found in array from the given position', () => {
      const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
      const currPosition: Vec2 = { x: 11, y: 12 };

      const foundTile = service.getTileFromPosition(currPosition, mockBoard.tiles);
      expect(foundTile).toBe(undefined);
    });
  });

  describe('getNumTileTypeInArray', () => {
    it('should return the number of tiles of a certain type in a tile array', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Moon);
      board.tiles[56].type = TileType.Ice;
      board.tiles[80].type = TileType.Ice;
      board.tiles[3].type = TileType.Ice;

      const nIceTiles = 3;

      expect(service.getNumTileTypeInArray(TileType.Ice, board.tiles)).toBe(nIceTiles);
      expect(service.getNumTileTypeInArray(TileType.Moon, board.tiles)).toBe(board.tiles.length - nIceTiles);
    });
  });

  describe('sanctuary & shuttle detection', () => {

    it('should return true when tile contains a Shuttle', () => {
      const mockTile: GameTile = {
        position: { x: 1, y: 1 },
        type: TileType.Sky,
        items: [{ type: ObjectType.Shuttle }],
        player: undefined
      };
  
      const result = service.hasSpaceShip(mockTile);
      expect(result).toBeTrue();
    });
  
    it('should return false when tile does not contain a Shuttle', () => {
      const mockTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [],
        player: undefined
      };
  
      const result = service.hasSpaceShip(mockTile);
      expect(result).toBeFalse();
    });
  
    it('should return true when tile contains a FightSanctuary', () => {
      const mockTile: GameTile = {
        position: { x: 0, y: 0 },
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary, sanctuaryId: 'S1' }],
        player: undefined
      };
  
      const result = service.hasSanctuary(mockTile);
      expect(result).toBeTrue();
    });
  
    it('should return true when tile contains a HealingSanctuary', () => {
      const mockTile: GameTile = {
        position: { x: 0, y: 0 },
        type: TileType.Sky,
        items: [{ type: ObjectType.HealingSanctuary, sanctuaryId: 'S2' }],
        player: undefined
      };
  
      const result = service.hasSanctuary(mockTile);
      expect(result).toBeTrue();
    });
  
    it('should return false when tile does not contain a sanctuary', () => {
      const mockTile: GameTile = {
        position: { x: 1, y: 1 },
        type: TileType.Sky,
        items: [],
        player: undefined
      };
  
      const result = service.hasSanctuary(mockTile);
      expect(result).toBeFalse();
    });
  
    it('should return sanctuaryId when sanctuary item exists', () => {
      const mockTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary, sanctuaryId: 'ABC123' }],
        player: undefined
      };
  
      expect(service.getSanctuaryId(mockTile)).toBe('ABC123');
    });
  
    it('should return empty string when no sanctuaryId is found', () => {
      const mockTile: GameTile = {
        position: { x: 1, y: 1 },
        type: TileType.Sky,
        items: [{ type: ObjectType.Flag }], 
        player: undefined
      };
  
      expect(service.getSanctuaryId(mockTile)).toBe('');
    });
  });

  describe('isSanctuaryNeighborTransitive', () => {

    it('should return true when tile is a direct neighbor', () => {
      const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
      const referencePosition: Vec2 = { x: 1, y: 1 };
      const directNeighbor = mockBoard.tiles.find(t => t.position.x === 1 && t.position.y === 2);
      expect(directNeighbor).toBeTruthy();
  
      const result = service.isSanctuaryNeighborTransitive(directNeighbor as GameTile, referencePosition, mockBoard);
      expect(result).toBeTrue();
    });
  
    it('should return true when tile shares a SanctuaryId with a neighbor of referencePosition', () => {
      const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
      const referencePosition: Vec2 = { x: 1, y: 1 };
  
      const neighborTile = mockBoard.tiles.find(t => t.position.x === 1 && t.position.y === 2);
      expect(neighborTile).toBeTruthy();
      (neighborTile as GameTile).items = [{ type: ObjectType.FightSanctuary, sanctuaryId: 'S1' }];
  
      const farTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary, sanctuaryId: 'S1' }],
        player: undefined
      };
  
      const result = service.isSanctuaryNeighborTransitive(farTile, referencePosition, mockBoard);
      expect(result).toBeTrue();
    });
  
    it('should return false when sanctuaryId does not match neighbor sanctuaryIds', () => {
      const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
      const referencePosition: Vec2 = { x: 1, y: 1 };
  
      const neighborTile = mockBoard.tiles.find(t => t.position.x === 1 && t.position.y === 2);
      expect(neighborTile).toBeTruthy();
      (neighborTile as GameTile).items = [{ type: ObjectType.FightSanctuary, sanctuaryId: 'A' }];
  
      const farTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary, sanctuaryId: 'B' }],
        player: undefined
      };
  
      const result = service.isSanctuaryNeighborTransitive(farTile, referencePosition, mockBoard);
      expect(result).toBeFalse();
    });
  
    it('should return false when neighbors have no sanctuary', () => {
      const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
      const referencePosition: Vec2 = { x: 1, y: 1 };
  
      const farTile: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary, sanctuaryId: 'X' }],
        player: undefined
      };
  
      const result = service.isSanctuaryNeighborTransitive(farTile, referencePosition, mockBoard);
      expect(result).toBeFalse();
    });
  
    it('should return false when tile has no sanctuaryId', () => {
      const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);
  
      const referencePosition: Vec2 = { x: 1, y: 1 };
  
      const tileNoSanctuary: GameTile = {
        position: { x: 2, y: 2 },
        type: TileType.Sky,
        items: [],
        player: undefined
      };
  
      const result = service.isSanctuaryNeighborTransitive(tileNoSanctuary, referencePosition, mockBoard);
      expect(result).toBeFalse();
    });
  
  });
  
});
