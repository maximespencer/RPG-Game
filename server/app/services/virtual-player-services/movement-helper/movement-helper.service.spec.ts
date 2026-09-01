import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { MovementHelperService } from './movement-helper.service';

describe('MovementHelperService', () => {
  let service: MovementHelperService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [MovementHelperService],
    }).compile();

    service = module.get<MovementHelperService>(MovementHelperService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createTileMap', () => {
    it('should create a map with position keys', () => {
      const tiles: GameTile[] = [
        { position: { x: 0, y: 0 }, type: TileType.Sky } as GameTile,
        { position: { x: 1, y: 2 }, type: TileType.Wall } as GameTile,
      ];

      const map = service.createTileMap(tiles);

      expect(map.size).toBe(tiles.length);
      expect(map.get('0,0')).toBe(tiles[0]);
      expect(map.get('1,2')).toBe(tiles[1]);
    });

    it('should return empty map for empty array', () => {
      const map = service.createTileMap([]);
      expect(map.size).toBe(0);
    });
  });

  describe('composePositionKey', () => {
    it('should create key from coordinates', () => {
      expect(service.composePositionKey({ x: 5, y: 10 })).toBe('5,10');
    });
  });

  describe('composeEdgeKey', () => {
    it('should create edge key between two positions', () => {
      const from = { x: 1, y: 2 };
      const to = { x: 3, y: 4 };
      expect(service.composeEdgeKey(from, to)).toBe('1,2->3,4');
    });
  });

  describe('generateNeighbors', () => {
    it('should return 4 neighbor positions', () => {
      const neighbors = service.generateNeighbors({ x: 5, y: 5 });

      const expectedNeighboursNum = 4;

      expect(neighbors).toHaveLength(expectedNeighboursNum);
      expect(neighbors).toContainEqual({ x: 6, y: 5 });
      expect(neighbors).toContainEqual({ x: 4, y: 5 });
      expect(neighbors).toContainEqual({ x: 5, y: 6 });
      expect(neighbors).toContainEqual({ x: 5, y: 4 });
    });
  });

  describe('findTileAtPosition', () => {
    it('should find tile with the position', () => {
      const tiles: GameTile[] = [
        { position: { x: 0, y: 0 }, type: TileType.Sky } as GameTile,
        { position: { x: 5, y: 10 }, type: TileType.Wall } as GameTile,
      ];

      const found = service.findTileAtPosition(tiles, { x: 5, y: 10 });

      expect(found).toBe(tiles[1]);
    });

    it('should return undefined if tile not found', () => {
      const tiles: GameTile[] = [
        { position: { x: 0, y: 0 }, type: TileType.Sky } as GameTile,
      ];

      const found = service.findTileAtPosition(tiles, { x: 5, y: 10 });

      expect(found).toBeUndefined();
    });
  });

  describe('resolveEffectiveTileType', () => {
    it('should return null for Wall', () => {
      const tile = { type: TileType.Wall } as unknown as GameTile;
      expect(service.resolveEffectiveTileType(tile)).toBeNull();
    });

    it('should return null for Teleportation', () => {
      const tile = { type: TileType.Teleportation } as unknown as GameTile;
      expect(service.resolveEffectiveTileType(tile)).toBeNull();
    });

    it('should return null for tile containing a HealingSanctuary', () => {
      const tile = {
        type: TileType.Sky,
        items: [{ type: ObjectType.HealingSanctuary }],
      } as unknown as GameTile;
      expect(service.resolveEffectiveTileType(tile)).toBeNull();
    });

    it('should return null for tile containing a FightSanctuary', () => {
      const tile = {
        type: TileType.Sky,
        items: [{ type: ObjectType.FightSanctuary }],
      } as unknown as GameTile;
      expect(service.resolveEffectiveTileType(tile)).toBeNull();
    });

    it('should return OpenedDoor for ClosedDoor', () => {
      const tile = { type: TileType.ClosedDoor } as unknown as GameTile;
      expect(service.resolveEffectiveTileType(tile)).toBe(TileType.OpenedDoor);
    });

    it('should return same type for other walkable types', () => {
      const tileSky = { type: TileType.Sky } as unknown as GameTile;
      const tileOpenedDoor = { type: TileType.OpenedDoor } as unknown as GameTile;

      expect(service.resolveEffectiveTileType(tileSky)).toBe(TileType.Sky);
      expect(service.resolveEffectiveTileType(tileOpenedDoor)).toBe(TileType.OpenedDoor);
    });
  });

  describe('calculateManhattanDistance', () => {
    it('should calculate distance for same position', () => {
      const expectedDistance = 0;
      expect(service.calculateManhattanDistance({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(expectedDistance);
    });

    it('should calculate horizontal distance', () => {
      const expectedDistance = 5;
      expect(service.calculateManhattanDistance({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe(expectedDistance);
    });

    it('should calculate vertical distance', () => {
      const expectedDistance = 3;
      expect(service.calculateManhattanDistance({ x: 0, y: 0 }, { x: 0, y: 3 })).toBe(expectedDistance);
    });

    it('should calculate diagonal distance', () => {
      const expectedDistance = 7;
      expect(service.calculateManhattanDistance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(expectedDistance);
    });

    it('should handle negative coordinates', () => {
      const expectedDistance = 7;
      expect(service.calculateManhattanDistance({ x: -2, y: -3 }, { x: 1, y: 1 })).toBe(expectedDistance);
    });
  });

  describe('checkIsAdjacent', () => {
    it('should return true for horizontally adjacent positions', () => {
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 6, y: 5 })).toBe(true);
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 4, y: 5 })).toBe(true);
    });

    it('should return true for vertically adjacent positions', () => {
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 5, y: 6 })).toBe(true);
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 5, y: 4 })).toBe(true);
    });

    it('should return false for diagonal positions', () => {
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 6, y: 6 })).toBe(false);
    });

    it('should return false for same position', () => {
      expect(service.checkIsAdjacent({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(false);
    });

    it('should return false for on adjacent positions', () => {
      expect(service.checkIsAdjacent({ x: 0, y: 0 }, { x: 10, y: 10 })).toBe(false);
    });
  });

  describe('buildTeleportPairMap', () => {
    it('should create Map for valid teleport pairs', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
        } as GameTile,
        {
          position: { x: 10, y: 10 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
        } as GameTile,
      ];

      const map = service.buildTeleportPairMap(tiles);

      expect(map.size).toBe(tiles.length);
      expect(map.get('0,0')).toEqual({ x: 10, y: 10 });
      expect(map.get('10,10')).toEqual({ x: 0, y: 0 });
    });

    it('should ignore teleport tiles without sharedId', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Teleportation,
          teleportationData: undefined,
        } as GameTile,
      ];

      const map = service.buildTeleportPairMap(tiles);

      expect(map.size).toBe(0);
    });

    it('should ignore pairs where one tile has a player', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
          player: { playerId: 'player1' } as Player,
          items: [],
        } as GameTile,
        {
          position: { x: 10, y: 10 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
        } as GameTile,
      ];

      const map = service.buildTeleportPairMap(tiles);

      expect(map.size).toBe(0);
    });

    it('should handle multiple independent teleport pairs', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
        } as GameTile,
        {
          position: { x: 10, y: 10 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal1' },
        } as GameTile,
        {
          position: { x: 5, y: 5 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal2' },
        } as GameTile,
        {
          position: { x: 15, y: 15 },
          type: TileType.Teleportation,
          teleportationData: { sharedId: 'portal2' },
        } as GameTile,
      ];

      const map = service.buildTeleportPairMap(tiles);

      expect(map.size).toBe(tiles.length);
      expect(map.get('0,0')).toEqual({ x: 10, y: 10 });
      expect(map.get('5,5')).toEqual({ x: 15, y: 15 });
    });
  });

  describe('findShuttleTiles', () => {
    it('should find tiles with shuttles on sky tiles', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Sky,
          items: [{ type: ObjectType.Shuttle }],
        } as GameTile,
        {
          position: { x: 5, y: 5 },
          type: TileType.Sky,
        } as GameTile,
      ];

      const shuttleTiles = service.findShuttleTiles(tiles);

      expect(shuttleTiles.size).toBe(1);
      expect(shuttleTiles.has('0,0')).toBe(true);
    });

    it('should return empty set if no shuttles', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Sky,
          items: [],
        } as GameTile,
      ];

      const shuttleTiles = service.findShuttleTiles(tiles);

      expect(shuttleTiles.size).toBe(0);
    });
  });

  describe('hasSkyTileWithShuttle', () => {
    it('should return true for sky tile with shuttle', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Sky,
          items: [{ type: ObjectType.Shuttle }],
        } as GameTile,
      ];

      expect(service.hasSkyTileWithShuttle(tiles, { x: 0, y: 0 })).toBe(true);
    });

    it('should return false for non-sky tile with shuttle', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Ice,
          items: [{ type: ObjectType.Shuttle }],
        } as GameTile,
      ];

      expect(service.hasSkyTileWithShuttle(tiles, { x: 0, y: 0 })).toBe(false);
    });

    it('should return false for sky tile without shuttle', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Sky,
          items: [],
        } as GameTile,
      ];

      expect(service.hasSkyTileWithShuttle(tiles, { x: 0, y: 0 })).toBe(false);
    });

    it('should return false for non-existent tile', () => {
      const tiles: GameTile[] = [];

      expect(service.hasSkyTileWithShuttle(tiles, { x: 0, y: 0 })).toBe(false);
    });

    it('should return false for sky tile with undefined items', () => {
      const tiles: GameTile[] = [
        {
          position: { x: 0, y: 0 },
          type: TileType.Sky,
          items: undefined,
        } as GameTile,
      ];

      expect(service.hasSkyTileWithShuttle(tiles, { x: 0, y: 0 })).toBe(false);
    });
  });
});
