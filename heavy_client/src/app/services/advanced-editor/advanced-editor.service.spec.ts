/* eslint-disable max-lines -- This file is intentionally long due to full test coverage */
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { EditorService } from '@app/services/editor-service/editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { AdvancedEditorService } from './advanced-editor.service';

describe('AdvancedEditorService', () => {
  let service: AdvancedEditorService;
  let editorServiceSpy: jasmine.SpyObj<EditorService>;
  let objectItemServiceSpy: jasmine.SpyObj<ObjectItemService>;
  let board: Board;

  beforeEach(() => {
    objectItemServiceSpy = jasmine.createSpyObj('ObjectItemService', [
      'getObjectImage',
      'increaseObjectCount',
      'decreaseObjectCount'
    ]);
    editorServiceSpy = jasmine.createSpyObj('EditorService', [
      'board',
    ]);
    objectItemServiceSpy.getObjectImage.and.returnValue('assets/mock.png');

    TestBed.configureTestingModule({
      providers: [
        { provide: ObjectItemService, useValue: objectItemServiceSpy },
        { provide: EditorService, useValue: editorServiceSpy }
      ]
    });

    service = TestBed.inject(AdvancedEditorService);
    board = makeBoard(BoardSize.Small, TileType.Sky);
    Object.defineProperty(editorServiceSpy, 'board', { get: () => board, configurable: true });
  });

  it('should create', () => {
    expect(service).toBeTruthy();
  });

  describe('Item handling', () => {
    it('should add item to an empty tile', () => {
      const tile: Tile = { type: TileType.Sky, position: { x: 1, y: 1 }, item: null };
      const item: ObjectItem = { type: ObjectType.Flag };
      service.addTileItem(tile, item);
      expect(tile.item).toEqual(item);
      expect(objectItemServiceSpy.decreaseObjectCount).toHaveBeenCalledWith(item.type);
    });

    it('should not add item to a wall or door tile', () => {
      const tile: Tile = { type: TileType.Wall, position: { x: 1, y: 1 }, item: null };
      service.addTileItem(tile, { type: ObjectType.Flag });
      expect(tile.item).toBeNull();
    });

    it('should remove item and increase count', () => {
      const tile: Tile = { type: TileType.Sky, position: { x: 1, y: 1 }, item: { type: ObjectType.Shuttle } };
      service.removeTileItem(tile);
      expect(tile.item).toBeNull();
      expect(objectItemServiceSpy.increaseObjectCount).toHaveBeenCalledWith(ObjectType.Shuttle);
    });
  });

  describe('handleDropBackInToolbox', () => {

    it('should remove tile item when dropped back in the toolbox', () => {
      const tile: Tile = { type: TileType.Sky, position: { x: 1, y: 1 }, item: { type: ObjectType.StartingPoint } };
      spyOn(service, 'removeTileItem');

      const event = {
        previousContainer: { id: 'tile-1-1' },
        item: { data: tile }
      } as unknown as CdkDragDrop<ObjectItem[]>;

      service.handleDropBackInToolbox(event);
      expect(service.removeTileItem).toHaveBeenCalledWith(tile);
    });
  });

  describe('Drop handling', () => {
    it('should handle drop from toolbox for normal object', () => {
      const tile = board.tiles[0];
      const item: ObjectItem = { type: ObjectType.Flag };
      const event = { item: { data: item } } as unknown as CdkDragDrop<ObjectItem>;
      spyOn(service, 'addTileItem');
      service.handleObjectDropFromToolbox(event, tile);
      expect(service.addTileItem).toHaveBeenCalledWith(tile, item);
    });

    it('should return early and NOT drop shuttle when isAllowedShuttleDrop returns false', () => {
      const tile: Tile = {
        type: TileType.Wall,
        position: { x: 0, y: 0 },
        item: null
      };

      const shuttleItem: ObjectItem = { type: ObjectType.Shuttle };

      const event = {
        item: { data: shuttleItem }
      } as unknown as CdkDragDrop<ObjectItem>;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- forcing private method return for coverage
      spyOn(service as any, 'isAllowedShuttleDrop').and.returnValue(false);
      const addSpy = spyOn(service, 'addTileItem');

      service.handleObjectDropFromToolbox(event, tile);

      expect(addSpy).not.toHaveBeenCalled();
    });
  });

  describe('handleObjectDropFromTile', () => {
    let sourceTile: Tile;
    let targetTile: Tile;

    beforeEach(() => {
      sourceTile = { type: TileType.Sky, position: { x: 0, y: 0 }, item: { type: ObjectType.StartingPoint } };
      targetTile = { type: TileType.Sky, position: { x: 1, y: 1 }, item: null };
    });

    it('should handle dropping a normal item from a tile', () => {
      const mockEvent = { item: { data: sourceTile } } as unknown as CdkDragDrop<Tile>;

      spyOn(service, 'removeTileItem');
      spyOn(service, 'addTileItem');

      service.handleObjectDropFromTile(mockEvent, targetTile);

      expect((service).removeTileItem).toHaveBeenCalledWith(sourceTile);
      expect((service).addTileItem).toHaveBeenCalledWith(targetTile, sourceTile.item as ObjectItem);
    });
  

    it('should NOT drop shuttle on invalid tile (non-Sky)', () => {
      sourceTile.item = { type: ObjectType.Shuttle };

      const nonSkyTile: Tile = {
        type: TileType.Moon,
        position: { x: 2, y: 2 },
        item: null
      };

      const event = { item: { data: sourceTile } } as unknown as CdkDragDrop<Tile>;

      spyOn(service, 'removeTileItem');
      spyOn(service, 'addTileItem');

      service.handleObjectDropFromTile(event, nonSkyTile);

      expect(service.removeTileItem).not.toHaveBeenCalled();
      expect(service.addTileItem).not.toHaveBeenCalled();
    });

    it('should allow shuttle drop on Sky tile', () => {
      sourceTile.item = { type: ObjectType.Shuttle };

      const skyTile: Tile = {
        type: TileType.Sky,
        position: { x: 2, y: 2 },
        item: null
      };

      const event = { item: { data: sourceTile } } as unknown as CdkDragDrop<Tile>;

      spyOn(service, 'removeTileItem');
      spyOn(service, 'addTileItem');

      service.handleObjectDropFromTile(event, skyTile);

      expect(service.removeTileItem).toHaveBeenCalledWith(sourceTile);
      expect(service.addTileItem).toHaveBeenCalledWith(skyTile, sourceTile.item as ObjectItem);
    });

  });

  it('should call cancelFirstTeleportation when tool changes', () => {
    const mockBoard = makeBoard(BoardSize.Small, TileType.Sky);
    const cancelSpy = spyOn(service, 'cancelFirstTeleportation');

    service.handleToolChange(mockBoard);

    expect(cancelSpy).toHaveBeenCalledWith(mockBoard);
  });

  it('should initialize teleportation data correctly', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 2, y: 3 },
      item: null
    };

    service['initializeTeleportationData'](tile);

    expect(tile.teleportationData).toBeTruthy();
    expect(tile.teleportationData?.sharedId).toBeTruthy();
    expect(tile.teleportationData?.overWrittenTile).toBeTruthy();

    expect(tile.teleportationData?.overWrittenTile).not.toBe(tile);

    expect(tile.teleportationData?.overWrittenTile.position)
      .toEqual({ x: 2, y: 3 });
  });

  it('should create teleportationData if it does not exist', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: undefined
    };

    service['lastTeleportationId'] = 'ABC123';
    service['teleportationPairIndexMap'].set('ABC123', 1);

    service['boundTile'](tile);

    expect(tile.teleportationData).toBeTruthy();
    expect(tile.teleportationData?.sharedId).toBe('ABC123');
    expect(tile.teleportationData?.overWrittenTile).toBeTruthy();
    expect(tile.teleportationData?.overWrittenTile).not.toBe(tile);
  });

  it('should update sharedId if teleportationData already exists', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 2, y: 2 },
      item: null,
      teleportationData: {
        sharedId: 'OLD_ID',
        overWrittenTile: { type: TileType.Sky, position: { x: 2, y: 2 }, item: null },
        pairIndex: 0
      }
    };

    service['lastTeleportationId'] = 'NEW_ID';
    service['teleportationPairIndexMap'].set('NEW_ID', 1);

    service['boundTile'](tile);

    expect(tile.teleportationData?.sharedId).toBe('NEW_ID');
  });

  it('should initialize teleportation data and set lastTeleportationId on first click', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: undefined
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const initSpy = spyOn<any>(service, 'initializeTeleportationData').and.callThrough(); //initializeTeleportationData is private

    service['leftClickCounter'] = 0;

    service.handleTeleportationPlacement(tile);

    expect(initSpy).toHaveBeenCalledWith(tile);
    expect(tile.teleportationData).toBeTruthy();

    // We disable this rule here because we just verified that teleportationData exists.  
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    expect(service['lastTeleportationId']).toBe(tile.teleportationData!.sharedId);
    expect(service['leftClickCounter']).toBe(1);
  });

  it('should bind tile on second click and reset leftClickCounter', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 2, y: 2 },
      item: null,
      teleportationData: undefined
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const boundSpy = spyOn<any>(service, 'boundTile'); //boundTile is private

    service['leftClickCounter'] = 1;

    service.handleTeleportationPlacement(tile);

    expect(boundSpy).toHaveBeenCalledWith(tile);
    expect(service['leftClickCounter']).toBe(0);
  });

  it('should restore previous type and reset counter when first teleportation tile exists', () => {
    const tile: Tile = {
      type: TileType.Teleportation,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: {
        sharedId: 'ABC',
        overWrittenTile: { type: TileType.Sky, position: { x: 1, y: 1 }, item: null },
        pairIndex: 0,
      }
    };

    const localBoard = { tiles: [tile] } as Board;

    service['leftClickCounter'] = 1;
    service['lastTeleportationId'] = 'ABC';
    // We disable the rule here because Jest cannot spy on private methods otherwise.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const restoreSpy = spyOn(service as any, 'restorePreviousType');

    service.cancelFirstTeleportation(localBoard);

    expect(restoreSpy).toHaveBeenCalledWith(tile);
    expect(service['leftClickCounter']).toBe(0);

  });

  it('should remove teleportation pair and reset tiles to Moon', () => {
    const tile1: Tile = {
      type: TileType.Teleportation,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: { sharedId: 'PAIR1', overWrittenTile: { type: TileType.Moon, position: { x: 1, y: 1 }, item: null }, pairIndex: 0 }
    };

    const tile2: Tile = {
      type: TileType.Teleportation,
      position: { x: 2, y: 2 },
      item: null,
      teleportationData: { sharedId: 'PAIR1', overWrittenTile: { type: TileType.Moon, position: { x: 2, y: 2 }, item: null }, pairIndex: 0 }
    };

    const tile3: Tile = {
      type: TileType.Moon,
      position: { x: 3, y: 3 },
      item: null,
      teleportationData: undefined
    };

    const localBoard = { tiles: [tile1, tile2, tile3] } as Board;

    service['removeTeleportationPair'](localBoard, 'PAIR1');

    expect(tile1.type).toBe(TileType.Moon);
    expect(tile2.type).toBe(TileType.Moon);
    expect(tile1.teleportationData).toBeUndefined();
    expect(tile2.teleportationData).toBeUndefined();

    expect(tile3.type).toBe(TileType.Moon);
    expect(tile3.teleportationData).toBeUndefined();
  });

  it('should restore previous tile type when teleportationData exists', () => {
    const tile: Tile = {
      type: TileType.Teleportation,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: {
        sharedId: 'X',
        overWrittenTile: { type: TileType.Sky, position: { x: 1, y: 1 }, item: null },
        pairIndex: 0,
      }
    };

    service['restorePreviousType'](tile);

    expect(tile.type).toBe(TileType.Sky);
  });

  it('should return false when tileType is not Teleportation', () => {
    const boardMock = makeBoard(BoardSize.Small, TileType.Sky);

    Object.defineProperty(editorServiceSpy, 'board', { get: () => boardMock });

    const result = service.isTeleportationPairLimitReached(TileType.Sky);
    expect(result).toBeFalse();
  });

  it('should restore previous type and reset counter when in first-click state', () => {
    const tile: Tile = {
      type: TileType.Teleportation,
      position: { x: 1, y: 1 },
      item: null,
      teleportationData: {
        sharedId: 'S1',
        overWrittenTile: { type: TileType.Sky, position: { x: 1, y: 1 }, item: null },
        pairIndex: 0,
      }
    };

    service['leftClickCounter'] = 1;
    service['lastTeleportationId'] = 'S1';
    // We disable the rule here because Jest cannot spy on private methods otherwise.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const restoreSpy = spyOn(service as any, 'restorePreviousType');

    service.handleTeleportationRemoval(tile);

    expect(restoreSpy).toHaveBeenCalledWith(tile);
    expect(service['leftClickCounter']).toBe(0);
  });

  it('should remove teleportation pair when sharedId exists and not first-click state', () => {
    const tile: Tile = {
      type: TileType.Teleportation,
      position: { x: 2, y: 2 },
      item: null,
      teleportationData: {
        sharedId: 'PAIR_123',
        overWrittenTile: { type: TileType.Sky, position: { x: 2, y: 2 }, item: null },
        pairIndex: 0,
      }
    };
    service['leftClickCounter'] = 0;
    // We disable the rule here because Jest cannot spy on private methods otherwise.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const removeSpy = spyOn(service as any, 'removeTeleportationPair');

    const boardMock = { tiles: [tile] } as Board;

    Object.defineProperty(editorServiceSpy, 'board', {
      get: () => boardMock
    });

    service.handleTeleportationRemoval(tile);

    expect(removeSpy).toHaveBeenCalledWith(boardMock, 'PAIR_123');
  });

  it('should reset teleportationPairCounter to 0', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private property for testing
    (service as any).teleportationPairCounter = 5;

    service.resetTeleportationPairCounter();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- accessing private property for testing
    expect((service as any).teleportationPairCounter).toBe(0);
  });

  it('should return early when teleportationData is not created after initializeTeleportationData', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 5, y: 5 },
      item: null
    };
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mocking private method for coverage
    spyOn<any>(service, 'initializeTeleportationData').and.callFake((t: Tile) => {
      t.teleportationData = undefined;
    });
  
    service.handleTeleportationPlacement(tile);
  
    expect(service['lastTeleportationId']).toBeUndefined();
  });

  it('should return early in boundTile when no index is found', () => {
    const tile: Tile = {
      type: TileType.Sky,
      position: { x: 6, y: 6 },
      item: null,
      teleportationData: undefined
    };
  
    service['lastTeleportationId'] = 'UNKNOWN_ID'; 
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- calling private method for coverage
    (service as any).boundTile(tile);
  
    expect(tile.teleportationData).toBeUndefined(); 
  });

  it('should return early in restorePreviousType when overWrittenTile is missing', () => {
    const tile: Tile = {
      type: TileType.Teleportation,
      position: { x: 4, y: 4 },
      item: null,
      teleportationData: {
        sharedId: 'X1',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- testing missing previous tile edge case
        overWrittenTile: undefined as any,
        pairIndex: 0
      }
    };
  
    const originalType = tile.type;
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- directly calling private method for coverage
    (service as any).restorePreviousType(tile);
  
    expect(tile.type).toBe(originalType); 
  });

  it('should return true when tileType is Teleportation AND teleportation pair limit is reached', () => {
    const tileType = TileType.Teleportation;
  
    Object.defineProperty(editorServiceSpy, 'board', {
      get: () => makeBoard(BoardSize.Small, TileType.Sky)
    });
  
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- forcing private method return for coverage
    spyOn<any>(service, 'isWithinTeleportationPairLimit').and.returnValue(false);
  
    const result = service.isTeleportationPairLimitReached(tileType);
  
    expect(result).toBeTrue();
  });
});
