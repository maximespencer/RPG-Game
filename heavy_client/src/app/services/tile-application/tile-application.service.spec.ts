import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TestBed } from '@angular/core/testing';
import { TileApplicationType } from '@app/enums/tile-application-types.enum';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { EditorService } from '@app/services/editor-service/editor.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { TileApplicationService } from './tile-application.service';
import SpyObj = jasmine.SpyObj;

describe('TileApplicationService', () => {
    let service: TileApplicationService;
    let editorServiceSpy: jasmine.SpyObj<EditorService>;
    let advancedEditorSpy: SpyObj<AdvancedEditorService>; beforeEach(() => {
        advancedEditorSpy = jasmine.createSpyObj('AdvancedEditorService', [
            'removeTileItem',
            'handleObjectDropFromTile',
            'handleObjectDropFromToolbox',
            'isTeleportationPairLimitReached',
            'handleToolChange',
            'handleTeleportationPlacement',
            'handleTeleportationRemoval'
        ]);
        editorServiceSpy = jasmine.createSpyObj('EditorService', [
            'board',
        ]);

        TestBed.configureTestingModule({
            providers: [
                { provide: AdvancedEditorService, useValue: advancedEditorSpy },
                { provide: EditorService, useValue: editorServiceSpy }
            ]
        });

        service = TestBed.inject(TileApplicationService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should return the visitedTiles', () => {
        const mockPosition: Vec2 = { x: 2, y: 3 };

        expect(service.getVisitedTiles().size).toBe(0);
        service['visitedTiles'].add(`${mockPosition.x},${mockPosition.y}`);
        expect(service.getVisitedTiles().size).toBe(1);
    });

    it('should add a position to visitedTiles', () => {
        const mockPosition: Vec2 = { x: 5, y: 4 };
        service.addVisitedTile(mockPosition);

        expect(service.getVisitedTiles().has('5,4')).toBe(true);
    });

    it('should check if a tile was visited', () => {
        const mockPosition: Vec2 = { x: 5, y: 4 };
        expect(service.hasTileVisited(mockPosition)).toBeFalse();
    });

    it('should clear all visited tiles', () => {
        service.addVisitedTile({ x: 2, y: 10 });
        service.addVisitedTile({ x: 4, y: 7 });

        expect(service.getVisitedTiles().size).toBe(2);
        service.clearVisitedTiles();
        expect(service.getVisitedTiles().size).toBe(0);
    });

    it('should set the activeTile to the given TileType', (done) => {
        service.setActiveTile(TileType.Moon);
        service.selectedTileType$.subscribe((activeTileValue) => {
            expect(activeTileValue).toEqual(TileType.Moon);
            done();
        });
    });

    it('should replace a tile with the selected tile', () => {
        const mockTile: Tile = { type: TileType.Sky, position: { x: 1, y: 2 }, item: null };

        service['selectedTileTypeSubject'].next(TileType.Moon);
        service.replaceTile(mockTile, TileApplicationType.Click);

        expect(mockTile.type).toEqual(TileType.Moon);
    });

    it('should replace tile with open door if type is closed door and selected type is closed door too', () => {
        const mockTile: Tile = { type: TileType.ClosedDoor, position: { x: 1, y: 2 }, item: null };

        service['selectedTileTypeSubject'].next(TileType.ClosedDoor);
        service.replaceTile(mockTile, TileApplicationType.Click);

        expect(mockTile.type).toEqual(TileType.OpenedDoor);
    });

    it('should not replace tile if no tile selected', () => {
        const mockTile: Tile = { type: TileType.ClosedDoor, position: { x: 1, y: 2 }, item: null };

        service['selectedTileTypeSubject'].next(null);
        service.replaceTile(mockTile, TileApplicationType.Click);

        expect(mockTile.type).toBe(TileType.ClosedDoor);
    });

    it('should not replace tile if teleporation tile and paint application', () => {
        const mockTile: Tile = { type: TileType.Sky, position: { x: 1, y: 2 }, item: null };

        service['selectedTileTypeSubject'].next(TileType.Teleportation);
        service.replaceTile(mockTile, TileApplicationType.Paint);

        expect(mockTile.type).toBe(TileType.Sky);
    });

    it('should call advancedEditorService methods when replacing a tile that contains an item and selected is wall/door', () => {
        const mockObject: ObjectItem = { type: ObjectType.StartingPoint };
        const mockTile: Tile = { type: TileType.Teleportation, position: { x: 1, y: 2 }, item: mockObject };
        service['selectedTileTypeSubject'].next(TileType.Wall);

        service.replaceTile(mockTile, TileApplicationType.Click);

        expect(advancedEditorSpy.removeTileItem).toHaveBeenCalledWith(mockTile);
    });

    it('should remove the tile and replace with the base tile (Sky)', () => {
        const mockTile: Tile = { type: TileType.Teleportation, position: { x: 1, y: 2 }, item: null };
        service.removeTile(mockTile);

        expect(mockTile.type).toEqual(TileType.Moon);
    });

    it('should handle right click on a tile with regular item by delegating to advancedEditorService.removeTileItem', () => {
        const tile: Tile = {
            type: TileType.Teleportation,
            position: { x: 1, y: 1 },
            item: { type: ObjectType.StartingPoint }
        };
        service.handleRightClickOnTile(tile);
        expect(advancedEditorSpy.removeTileItem).toHaveBeenCalledWith(tile);
    });

    it('should handle right click on empty tile by removing tile locally', () => {
        const tile: Tile = { type: TileType.Teleportation, position: { x: 1, y: 1 }, item: null };
        const spy = spyOn(service, 'removeTile');
        service.handleRightClickOnTile(tile);
        expect(spy).toHaveBeenCalledWith(tile);
    });

    describe('estimateTilePath', () => {
        it('should compute a continuous path between two points', () => {
            const path = service.estimateTilePath({ x: 0, y: 0 }, { x: 3, y: 3 });
            expect(path).toEqual([
                { x: 0, y: 0 },
                { x: 1, y: 1 },
                { x: 2, y: 2 },
                { x: 3, y: 3 }
            ]);
        });
    });

    describe('onObjectDropOnBoard', () => {
        let mockTile: Tile;

        beforeEach(() => {
            mockTile = { type: TileType.Ice, position: { x: 1, y: 1 }, item: null };
        });

        it('should call handleObjectDropFromToolbox on advancedEditorService when dropping from object-palette-list to a tile', () => {
            const mockEvent = {
                isPointerOverContainer: true,
                previousContainer: { id: 'object-palette-list' },
                container: { id: 'tile-1-1' },
                item: { data: { type: ObjectType.StartingPoint } },
            } as unknown as CdkDragDrop<ObjectItem | Tile>;

            service.onObjectDropOnBoard(mockEvent, mockTile);

            expect(advancedEditorSpy.handleObjectDropFromToolbox).toHaveBeenCalledWith(
                mockEvent as CdkDragDrop<ObjectItem>,
                mockTile
            );
        });

        it('should call handleObjectDropFromTile on advancedEditorService when dropping from a tile', () => {
            const sourceTile: Tile = { type: TileType.Moon, position: { x: 2, y: 2 }, item: { type: ObjectType.StartingPoint } };
            const mockEvent = {
                isPointerOverContainer: true,
                previousContainer: { id: 'tile-2-2', data: sourceTile },
                container: { id: 'tile-1-1' },
                item: { data: sourceTile },
            } as unknown as CdkDragDrop<ObjectItem | Tile>;

            service.onObjectDropOnBoard(mockEvent, mockTile);

            expect(advancedEditorSpy.handleObjectDropFromTile).toHaveBeenCalledWith(
                mockEvent as CdkDragDrop<Tile>,
                mockTile
            );
        });

        it('should not call anything when event.isPointerOverContainer is false', () => {
            const mockEvent = {
                isPointerOverContainer: false,
                previousContainer: { id: 'object-palette-list' },
                container: { id: 'tile-1-1' },
                item: { data: { type: ObjectType.StartingPoint } },
            } as unknown as CdkDragDrop<ObjectItem | Tile>;

            service.onObjectDropOnBoard(mockEvent, mockTile);

            expect(advancedEditorSpy.handleObjectDropFromToolbox).not.toHaveBeenCalled();
            expect(advancedEditorSpy.handleObjectDropFromTile).not.toHaveBeenCalled();
        });
    });

    it('should call setActiveTile(null) when teleportation pair limit is reached', () => {
        const tile: Tile = {
            type: TileType.Sky,
            position: { x: 1, y: 1 },
            item: null
        };


        service['selectedTileTypeSubject'].next(TileType.Teleportation);

        advancedEditorSpy.isTeleportationPairLimitReached.and.returnValue(true);
        const setActiveSpy = spyOn(service, 'setActiveTile');

        service.replaceTile(tile, TileApplicationType.Click);
        expect(setActiveSpy).toHaveBeenCalledOnceWith(null);
    });

    it('should call handleTeleportationRemoval and stop when tile is teleportation with data', () => {
        const tile: Tile = {
            type: TileType.Teleportation,
            position: { x: 1, y: 1 },
            item: null,
            teleportationData: {
                sharedId: 'ID',
                overWrittenTile: {
                    type: TileType.Sky,
                    position: { x: 1, y: 1 },
                    item: null
                },
                pairIndex: 0,
            }
        };
        const spy = advancedEditorSpy.handleTeleportationRemoval;

        service.removeTile(tile);
        expect(spy).toHaveBeenCalledOnceWith(tile);
        expect(tile.type).toBe(TileType.Teleportation);
    });

    it('should call handleTeleportationPlacement when selecting teleportation on a different tile type', () => {
        const tile: Tile = {
            type: TileType.Sky,
            position: { x: 1, y: 1 },
            item: { type: ObjectType.StartingPoint }
        };


        service['selectedTileTypeSubject'].next(TileType.Teleportation);

        service.replaceTile(tile, TileApplicationType.Click);

        expect(advancedEditorSpy.handleTeleportationPlacement).toHaveBeenCalledWith(tile);
    });

    it('should return immediately when tile is null', () => {
        const spyRemove = spyOn(service, 'removeTile');
    
        service.handleRightClickOnTile(null as unknown as Tile);
    
        expect(advancedEditorSpy.removeTileItem).not.toHaveBeenCalled();
        expect(spyRemove).not.toHaveBeenCalled(); 
    });

    describe('estimateTilePath - step direction', () => {
        it('should use stepx = -1 when end.x < start.x', () => {
            const path = service.estimateTilePath({ x: 2, y: 0 }, { x: 0, y: 0 });
    
            expect(path).toEqual([
                { x: 2, y: 0 },
                { x: 1, y: 0 },
                { x: 0, y: 0 }
            ]);
        });
    
        it('should use stepy = -1 when end.y < start.y', () => {
            const path = service.estimateTilePath({ x: 0, y: 2 }, { x: 0, y: 0 });
    
            expect(path).toEqual([
                { x: 0, y: 2 },
                { x: 0, y: 1 },
                { x: 0, y: 0 }
            ]);
        });
    });
});