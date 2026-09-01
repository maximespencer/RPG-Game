import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injector, runInInjectionContext, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatGridListModule } from '@angular/material/grid-list';
import { ClickState } from '@app/enums/click-state.enum';
import { TileApplicationType } from '@app/enums/tile-application-types.enum';
import { AdvancedEditorService } from '@app/services/advanced-editor/advanced-editor.service';
import { BoardService } from '@app/services/board-services/board.service';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { ObjectItem } from '@common/interfaces/object.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { BoardComponent } from './board.component';
import SpyObj = jasmine.SpyObj;

describe('BoardComponent', () => {
    let component: BoardComponent;
    let fixture: ComponentFixture<BoardComponent>;
    let boardServiceSpy: SpyObj<BoardService>;
    let tileApplicationServiceSpy: SpyObj<TileApplicationService>;
    let advancedEditorService: SpyObj<AdvancedEditorService>;

    let httpMock: HttpTestingController;

    const mockBoardSmall: Board = makeBoard(BoardSize.Small, TileType.Sky);

    beforeEach(async () => {

        boardServiceSpy = jasmine.createSpyObj('BoardService', ['generateNewBoard']);
        boardServiceSpy.generateNewBoard.and.returnValue(mockBoardSmall);

        tileApplicationServiceSpy = jasmine.createSpyObj('TileApplicationService', [
            'replaceTile',
            'removeTile',
            'addVisitedTile',
            'hasTileVisited',
            'clearVisitedTiles',
            'handleRightClickOnTile',
            'onObjectDropOnBoard',
            'estimateTilePath'
        ]);
        advancedEditorService = jasmine.createSpyObj('AdvancedEditorService', [
            'addTileItem',
            'removeTileItem',
            'sanctuaryRemoveSignal',
            'removeSanctuary',
            'findSanctuaryTilesWithId']);
        tileApplicationServiceSpy.replaceTile.and.returnValue();
        tileApplicationServiceSpy.removeTile.and.returnValue();
        advancedEditorService.addTileItem.and.returnValue();
        tileApplicationServiceSpy.addVisitedTile.and.returnValue();
        advancedEditorService.sanctuaryRemoveSignal.and.returnValue(null);
        tileApplicationServiceSpy.estimateTilePath.and.returnValue([]);

        await TestBed.configureTestingModule({
            imports: [BoardComponent, MatGridListModule],
            providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting(),
            { provide: BoardService, useValue: boardServiceSpy },
            { provide: TileApplicationService, useValue: tileApplicationServiceSpy },
            { provide: AdvancedEditorService, useValue: advancedEditorService }
            ]
        })
            .compileComponents();
        httpMock = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(BoardComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });
    afterEach(() => {
        httpMock.verify();
    });
    it('should create', () => {
        expect(component).toBeTruthy();
    });
    describe('sanctuary removal effect', () => {
        it('should call removeSanctuary when sanctuaryRemoveSignal returns a tile', () => {
            //TODO: write test. mock signal(not empty tile)
        });
        it('should not call removeSanctuary when sanctuaryRemoveSignal returns null', () => {
            const mockSanctuarySignal: WritableSignal<Tile | null> = signal<Tile | null>(null);

            Object.defineProperty(tileApplicationServiceSpy, 'sanctuaryRemoveSignal', {
                get: () => mockSanctuarySignal
            });
            mockSanctuarySignal.set(null);
            runInInjectionContext(TestBed.inject(Injector), () => {
                component.listenToSanctuaryChanges();
            });

            expect(advancedEditorService.removeSanctuary).not.toHaveBeenCalled();
        });

    });

    it('should handle a left click event on a tile and tile not visited', () => {
        const mockBoard: Board = { ...mockBoardSmall };
        const mockTile: Tile = { type: TileType.Ice, position: { x: 5, y: 5 }, item: null };
        const mockEvent = { button: ClickState.Left } as MouseEvent;
        tileApplicationServiceSpy.hasTileVisited.and.returnValue(false);

        component['board'] = mockBoard;
        component['onTileMouseDown'](mockEvent, mockTile);

        expect(component['isLeftClick']).toBe(true);
        expect(component['isRightClick']).toBe(false);
        expect(component['lastTilePosition']).toEqual({ x: 5, y: 5 });
        expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledWith(mockTile, mockBoard.tiles, TileApplicationType.Click);
    });

    it('should handle a left click event on a tile and tile visited', () => {
        const mockTile: Tile = { type: TileType.Ice, position: { x: 5, y: 5 }, item: null };
        const mockEvent = { button: ClickState.Left } as MouseEvent;
        tileApplicationServiceSpy.hasTileVisited.and.returnValue(true);

        component['onTileMouseDown'](mockEvent, mockTile);

        expect(component['isLeftClick']).toBe(true);
        expect(component['isRightClick']).toBe(false);
        expect(component['lastTilePosition']).toEqual({ x: 5, y: 5 });
        expect(tileApplicationServiceSpy.replaceTile).not.toHaveBeenCalled();
    });

    it('should handle a right click event on a tile', () => {
        const mockTile: Tile = { type: TileType.Moon, position: { x: 3, y: 6 }, item: null };
        const mockEvent = { button: ClickState.Right } as MouseEvent;
        const mockBoard: Board = { ...mockBoardSmall };

        component['board'] = mockBoard;
        component['onTileMouseDown'](mockEvent, mockTile);

        expect(component['isLeftClick']).toBe(false);
        expect(component['isRightClick']).toBe(true);
        expect(component['lastTilePosition']).toEqual({ x: 3, y: 6 });
        expect(tileApplicationServiceSpy.handleRightClickOnTile).toHaveBeenCalledWith(mockTile, mockBoard.tiles);
    });

    it('should handle mouse entering the board while left button down and replace tiles on the path', () => {
        const mockBoard: Board = { ...mockBoardSmall };
        const startTile: Tile = { type: TileType.Sky, position: { x: 0, y: 3 }, item: null };
        const endTile: Tile = { type: TileType.Sky, position: { x: 0, y: 0 }, item: null };
        const nExpectedTiles = 3;
        const mockEvent = { button: ClickState.Left } as MouseEvent;

        const mockPath = [
            { x: 0, y: 3 },
            { x: 0, y: 2 },
            { x: 0, y: 1 },
            { x: 0, y: 0 },
        ];
        tileApplicationServiceSpy.estimateTilePath.and.returnValue(mockPath as Vec2[]);

        component['board'] = mockBoard;
        component['onTileMouseDown'](mockEvent, startTile);
        component['onBoardMouseEnter'](endTile);

        expect(component['lastTilePosition']).toEqual({ x: 0, y: 0 });

        /** eslint disabled because 5 is the number of expected calls to this method.
         * it is unique to this test. 
         * We expect it to be called 5 times because the first tile is "replaced" twice and there
         * are 3 other tiles in the expect path
         */

        // eslint-disable-next-line @typescript-eslint/no-magic-numbers
        expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledTimes(5);

        for (let i = nExpectedTiles; i >= 0; i--) {
            expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledWith(
                jasmine.objectContaining({ position: { x: 0, y: i } }),
                mockBoard.tiles,
                TileApplicationType.Paint,
            );
        }

    });

    it('should handle mouse entering the board while left button down with tiles already visited', () => {
        const mockBoard: Board = { ...mockBoardSmall };
        const startTile: Tile = { type: TileType.Sky, position: { x: 0, y: 3 }, item: null };
        const endTile: Tile = { type: TileType.Sky, position: { x: 0, y: 0 }, item: null };
        const mockEvent = { button: ClickState.Left } as MouseEvent;
        tileApplicationServiceSpy.hasTileVisited.and.returnValue(true);


        component['board'] = mockBoard;
        component['onTileMouseDown'](mockEvent, startTile);
        component['onBoardMouseEnter'](endTile);

        expect(component['lastTilePosition']).toEqual({ x: 0, y: 0 });
        expect(tileApplicationServiceSpy.replaceTile).not.toHaveBeenCalled();
    });

    it('should handle mouse entering the board while right button down and remove the tiles on the path', () => {
        const mockBoard: Board = { ...mockBoardSmall };
        const startTile: Tile = { type: TileType.Sky, position: { x: 0, y: 0 }, item: null };
        const endTile: Tile = { type: TileType.Sky, position: { x: 1, y: 2 }, item: null };
        const mockEvent = { button: ClickState.Right } as MouseEvent;

        const mockPath = [
            { x: 0, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 2 },
        ];
        tileApplicationServiceSpy.estimateTilePath.and.returnValue(mockPath);

        component['board'] = mockBoard;
        component['onTileMouseDown'](mockEvent, startTile);
        component['onBoardMouseEnter'](endTile);

        expect(component['lastTilePosition']).toEqual({ x: 1, y: 2 });

        /** eslint disabled because 3 is the number of expected calls to this method.
         * it is unique to this test. 
         * We expect it to be called 3 times because there
         * are 3 tiles in the expect path
         */
        // eslint-disable-next-line @typescript-eslint/no-magic-numbers
        expect(tileApplicationServiceSpy.removeTile).toHaveBeenCalledTimes(3);
        expect(tileApplicationServiceSpy.removeTile).toHaveBeenCalledWith(
            jasmine.objectContaining({ position: { x: 0, y: 0 } })
        );
        expect(tileApplicationServiceSpy.removeTile).toHaveBeenCalledWith(
            jasmine.objectContaining({ position: { x: 0, y: 1 } })
        );
        expect(tileApplicationServiceSpy.removeTile).toHaveBeenCalledWith(
            jasmine.objectContaining({ position: { x: 1, y: 2 } })
        );

    });

    it('should reset click states and last tile position when mouseup event', () => {
        component['isLeftClick'] = true;
        component['isRightClick'] = true;
        component['lastTilePosition'] = { x: 0, y: 0 };

        window.dispatchEvent(new MouseEvent('mouseup'));

        expect(component['isLeftClick']).toBe(false);
        expect(component['isRightClick']).toBe(false);
        expect(component['lastTilePosition']).toBeNull();
    });

    it('should not allow object drop if pointer is not over container', () => {
        const mockEvent = {
            isPointerOverContainer: false,
            item: {
                data: { type: ObjectType.HealingSanctuary }
            }
        } as CdkDragDrop<ObjectItem | Tile>;

        const mockTile: Tile = { type: TileType.Ice, position: { x: 1, y: 2 }, item: null };

        component['onObjectDrop'](mockEvent, mockTile);
        expect(advancedEditorService.addTileItem).not.toHaveBeenCalled();

    });


    it('should handle object drop onto tile from tile', () => {
        const mockObject: ObjectItem = { type: ObjectType.HealingSanctuary };
        const mockSourceTile: Tile = { type: TileType.Moon, position: { x: 3, y: 5 }, item: mockObject };
        const mockTile: Tile = { type: TileType.Ice, position: { x: 1, y: 2 }, item: null };

        const mockEvent = {
            isPointerOverContainer: true,
            previousContainer: {
                id: 'tile-3-5',
                data: mockSourceTile,
            },
            container: {
                id: 'tile-1-2',
            },
            item: {
                data: mockSourceTile
            },
        } as CdkDragDrop<ObjectItem | Tile>;

        const mockPath = [
            { x: 3, y: 5 },
            { x: 1, y: 2 },
        ];
        tileApplicationServiceSpy.estimateTilePath.and.returnValue(mockPath);

        component['board'] = mockBoardSmall;
        component['onObjectDrop'](mockEvent, mockTile);

        expect(tileApplicationServiceSpy.onObjectDropOnBoard).toHaveBeenCalledWith(
            mockEvent,
            mockTile,
            BoardSize.Small,
            mockBoardSmall.tiles
        );
    });

    it('should not allow object drop if pointer not over container on drop', () => {
        const mockEvent = {
            isPointerOverContainer: false,
            container: {
                id: 'tile-1-2',
            },
            item: {
                data: { type: TileType.Moon, position: { x: 3, y: 5 }, item: ObjectType.HealingSanctuary }
            },
        } as CdkDragDrop<ObjectItem | Tile>;

        const mockTile: Tile = { type: TileType.Ice, position: { x: 1, y: 2 }, item: null };

        component['onObjectDrop'](mockEvent, mockTile);
        expect(advancedEditorService.addTileItem).not.toHaveBeenCalled();
    });

    it('should return a string with tile position to help tracking', () => {
        const mockTile: Tile = { type: TileType.Ice, position: { x: 1, y: 2 }, item: null };

        expect(component['trackTileId'](mockTile)).toEqual('1-2');
    });
    it('should call cancelFirstTeleportation when Escape is pressed', () => {
        const mockBoard: Board = { ...mockBoardSmall };
        component['board'] = mockBoard;

        advancedEditorService.cancelFirstTeleportation = jasmine.createSpy();

        const event = new KeyboardEvent('keydown', { key: 'Escape' });
        document.dispatchEvent(event);

        expect(advancedEditorService.cancelFirstTeleportation).toHaveBeenCalledOnceWith(mockBoard);
    });

    describe('dragging sanctuary tiles', () => {
        let sanctuaryTile1: Tile;
        let sanctuaryTile2: Tile;
        let normalTile: Tile;

        beforeEach(() => {
            sanctuaryTile1 = { type: TileType.Sky, position: { x: 0, y: 0 }, item: { type: ObjectType.FightSanctuary, sanctuaryId: 's1' } };
            sanctuaryTile2 = { type: TileType.Sky, position: { x: 0, y: 1 }, item: { type: ObjectType.FightSanctuary, sanctuaryId: 's1' } };
            normalTile = { type: TileType.Sky, position: { x: 1, y: 0 }, item: null };

            component['board'] = { tiles: [sanctuaryTile1, sanctuaryTile2, normalTile] };
        });

        it('should populate draggedSanctuaryTiles on drag start', () => {
            advancedEditorService.findSanctuaryTilesWithId.and.returnValue([sanctuaryTile1, sanctuaryTile2]);
            component['onDragStart'](sanctuaryTile1);

            expect(component['draggedSanctuaryTiles'].has(sanctuaryTile1.position)).toBeTrue();
            expect(component['draggedSanctuaryTiles'].has(sanctuaryTile2.position)).toBeTrue();
            expect(advancedEditorService.findSanctuaryTilesWithId).toHaveBeenCalledWith(sanctuaryTile1, component['board'].tiles);
        });

        it('should clear draggedSanctuaryTiles on drag end', () => {
            component['draggedSanctuaryTiles'] = new Set([sanctuaryTile1.position, sanctuaryTile2.position]);
            component['onDragEnd']();
            expect(component['draggedSanctuaryTiles'].size).toBe(0);
        });

        it('should hide tiles that are being dragged', () => {
            component['draggedSanctuaryTiles'] = new Set([sanctuaryTile1.position]);
            expect(component['hideItem'](sanctuaryTile1)).toBeTrue();
            expect(component['hideItem'](sanctuaryTile2)).toBeFalse();
        });
    });

    it('should skip positions with no tile when handling tile actions', () => {
        const board: Board = {
            tiles: [
                { type: TileType.Sky, position: { x: 0, y: 0 }, item: null },
                { type: TileType.Sky, position: { x: 2, y: 0 }, item: null },
            ],
        };
        const startTile = board.tiles[0];
        const endTile: Tile = { type: TileType.Sky, position: { x: 2, y: 0 }, item: null };
        const mockPath: Vec2[] = [
            { x: 0, y: 0 },
            { x: 1, y: 0 }, 
            { x: 2, y: 0 },
        ];
    
        component['board'] = board;
        component['isLeftClick'] = true;
        component['lastTilePosition'] = startTile.position;
        tileApplicationServiceSpy.estimateTilePath.and.returnValue(mockPath);
        tileApplicationServiceSpy.hasTileVisited.and.returnValue(false);
    
        component['onBoardMouseEnter'](endTile);
    
        expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledTimes(2);
        expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledWith(
            jasmine.objectContaining({ position: { x: 0, y: 0 } }),
            board.tiles,
            TileApplicationType.Paint,
        );
        expect(tileApplicationServiceSpy.replaceTile).toHaveBeenCalledWith(
            jasmine.objectContaining({ position: { x: 2, y: 0 } }),
            board.tiles,
            TileApplicationType.Paint,
        );
    });

});
