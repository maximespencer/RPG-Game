import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ArrowKeyState } from '@app/enums/arrow-key-state.enum';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DIRECTIONS } from '@common/constants/directions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Subject } from 'rxjs';
import { gameTile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { GameBoardComponent } from './game-board.component';

describe('GameBoardComponent', () => {
    let component: GameBoardComponent;
    let fixture: ComponentFixture<GameBoardComponent>;
    let mockCoordinator: jasmine.SpyObj<GameCoordinatorService>;

    let board$: Subject<GameBoard>;
    let isDebugMode$: Subject<boolean>;
    let playerMoved$: Subject<void>;
    let doorToggled$: Subject<void>;
    let turnStarted$: Subject<void>;
    let turnEnded$: Subject<void>;

    beforeEach(async () => {

        board$ = new Subject();
        isDebugMode$ = new Subject();
        playerMoved$ = new Subject();
        doorToggled$ = new Subject();
        turnStarted$ = new Subject();
        turnEnded$ = new Subject();

        mockCoordinator = jasmine.createSpyObj('GameCoordinatorService', [
            'toggleDebugMode',
            'handleMove',
            'handleDebugJump',
            'isTileAccessible',
            'getAccessibleTiles',
            'handleIfTurnShouldEnd',
            'isOnSpaceShip'
        ]);


        Object.defineProperty(mockCoordinator, 'board$', {
            get: () => board$,
            configurable: true,
        });
        Object.defineProperty(mockCoordinator, 'isDebugMode$', {
            get: () => isDebugMode$,
            configurable: true,
        });
        Object.defineProperty(mockCoordinator, 'playerMoved$', {
            get: () => playerMoved$,
            configurable: true,
        });
        Object.defineProperty(mockCoordinator, 'doorToggled$', {
            get: () => doorToggled$,
            configurable: true,
        });
        Object.defineProperty(mockCoordinator, 'turnStarted$', {
            get: () => turnStarted$,
            configurable: true,
        });
        Object.defineProperty(mockCoordinator, 'turnEnded$', {
            get: () => turnEnded$,
            configurable: true,
        });


        await TestBed.configureTestingModule({
            imports: [GameBoardComponent],
            providers: [
                { provide: GameCoordinatorService, useValue: mockCoordinator },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(GameBoardComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => {
        fixture.destroy();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('ngOnInit', () => {
        it('should call setupSubscriptions', () => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const setupSpy = spyOn<any>(component as any, 'setupSubscriptions');

            component.ngOnInit();
            expect(setupSpy).toHaveBeenCalled();
        });

        it('should set boardSize', () => {
            Object.defineProperty(mockCoordinator, 'boardSize', {
                get: () => BoardSize.Medium,
            });

            component.ngOnInit();
            expect(component['boardSize']).toEqual(BoardSize.Medium);
        });
    });

    describe('ngOnDestroy', () => {
        it('should unsubscribe from all subscriptions', () => {
            spyOn(component['subscriptions'], 'unsubscribe');

            component.ngOnDestroy();

            expect(component['subscriptions'].unsubscribe).toHaveBeenCalled();
        });
    });

    describe('isKeyReleased', () => {
        it('should return true if keyReleased has a value', () => {
            component['keyReleased'] = ArrowKeyState.Left;
            expect(component['isKeyReleased']).toBeTrue();
        });

        it('should return false if keyReleased is null', () => {
            component['keyReleased'] = null;
            expect(component['isKeyReleased']).toBeFalse();
        });
    });

    describe('handleArrowKeyRelease', () => {
        let mockEvent: KeyboardEvent;

        beforeEach(() => {
            component['accessibleTiles'] = [gameTile(1, 1, TileType.Sky), gameTile(0, 1, TileType.Ice), gameTile(1, 0, TileType.Sky)];
            Object.defineProperty(mockCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });

            Object.defineProperty(mockCoordinator, 'isOrganizer', {
                get: () => true,
                configurable: true,
            });
            component['keyReleased'] = null;
        });

        it('should not handle arrow key if not my turn', () => {
            Object.defineProperty(mockCoordinator, 'isMyTurn', {
                get: () => false,
                configurable: true,
            });
            component['keyReleased'] = null;
            mockEvent = new KeyboardEvent('keyup', { code: 'ArrowUp' });

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const findDirectionSpy = spyOn<any>(component as any, 'findKeyDirection');

            component.handleArrowKeyRelease(mockEvent);
            expect(findDirectionSpy).not.toHaveBeenCalled();
        });

        it('should not handle arrow key if keyrelease', () => {
            component['keyReleased'] = ArrowKeyState.Down;
            mockEvent = new KeyboardEvent('keyup', { code: 'ArrowUp' });

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const findDirectionSpy = spyOn<any>(component as any, 'findKeyDirection');

            component.handleArrowKeyRelease(mockEvent);
            expect(findDirectionSpy).not.toHaveBeenCalled();
        });

        it('should not handle anything if key does not start with arrow or KeyD', () => {
            mockEvent = new KeyboardEvent('keyup', { code: 'Enter' });

            mockCoordinator.toggleDebugMode.and.returnValue();

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const findDirectionSpy = spyOn<any>(component as any, 'findKeyDirection');

            component.handleArrowKeyRelease(mockEvent);

            expect(mockCoordinator.toggleDebugMode).not.toHaveBeenCalled();
            expect(findDirectionSpy).not.toHaveBeenCalled();
        });

        it('should handle arrow key release', () => {
            const accessibleTiles: GameTile[] = [gameTile(0, 1, TileType.Ice), gameTile(1, 0, TileType.Sky)];
            component['accessibleTiles'] = accessibleTiles;
            mockEvent = new KeyboardEvent('keyup', { code: 'ArrowUp' });

            component.handleArrowKeyRelease(mockEvent);

            expect(mockCoordinator.handleMove).toHaveBeenCalledWith(
                DIRECTIONS.north,
                accessibleTiles,
            );
            expect(component['keyReleased']).toBeNull();
        });

        it('should call toggleDebugMode if d is pressed and user is organizer', () => {
            mockEvent = new KeyboardEvent('keyup', { key: 'd', code: 'KeyD' });

            component.handleArrowKeyRelease(mockEvent);

            expect(mockCoordinator.toggleDebugMode).toHaveBeenCalled();
        });

        it('should not call toggleDebugMode if KeyQ is pressed but user is not organizer', () => {
            mockEvent = new KeyboardEvent('keyup', { key: 'd', code: 'KeyD' });
            Object.defineProperty(mockCoordinator, 'isOrganizer', {
                get: () => false,
                configurable: true,
            });

            component.handleArrowKeyRelease(mockEvent);
            expect(mockCoordinator.toggleDebugMode).not.toHaveBeenCalled();
        });
    });

    describe('preventArrowScroll', () => {
        const keydown = (code: string, target: EventTarget = document.body) => {
            const event = new KeyboardEvent('keydown', { code, cancelable: true });
            Object.defineProperty(event, 'target', { value: target });
            component.preventArrowScroll(event);
            return event;
        };

        it('keeps the arrows from scrolling the page', () => {
            expect(keydown('ArrowDown').defaultPrevented).toBeTrue();
            expect(keydown('ArrowUp').defaultPrevented).toBeTrue();
        });

        it('leaves other keys alone', () => {
            expect(keydown('KeyA').defaultPrevented).toBeFalse();
        });

        it('leaves the arrows to a text field such as the chat', () => {
            expect(keydown('ArrowLeft', document.createElement('input')).defaultPrevented).toBeFalse();
            expect(keydown('ArrowUp', document.createElement('textarea')).defaultPrevented).toBeFalse();
        });
    });

    describe('trackTileId', () => {
        it('should return a string of a tile position in the format x-y', () => {
            const xPosition = 3;
            const yPosition = 4;
            const mockTile: GameTile = gameTile(xPosition, yPosition, TileType.Moon);
            expect(component['trackTileId'](mockTile)).toBe(`${xPosition}-${yPosition}`);
        });
    });


    describe('isTileAccessible', () => {
        it('should call isTileAccessible and return a bool', () => {
            const accessibleTiles: GameTile[] = [gameTile(0, 1, TileType.Ice), gameTile(1, 0, TileType.Sky)];
            component['accessibleTiles'] = accessibleTiles;
            const mockTile = gameTile(1, 1, TileType.Moon);
            mockCoordinator.isTileAccessible.and.returnValue(false);

            expect(component['isTileAccessible'](mockTile)).toBeFalse();
        });
    });


    describe('findKeyDirection', () => {
        it('should return north direction for arrowup', () => {
            const result = component['findKeyDirection']('arrowup');
            expect(component['keyReleased']).toBe(ArrowKeyState.Up);
            expect(result).toBeDefined();
        });

        it('should return south direction for arrowdown', () => {
            const result = component['findKeyDirection']('arrowdown');
            expect(component['keyReleased']).toBe(ArrowKeyState.Down);
            expect(result).toBeDefined();
        });

        it('should return west direction for arrowleft', () => {
            const result = component['findKeyDirection']('arrowleft');
            expect(component['keyReleased']).toBe(ArrowKeyState.Left);
            expect(result).toBeDefined();
        });

        it('should return east direction for arrowright', () => {
            const result = component['findKeyDirection']('arrowright');
            expect(component['keyReleased']).toBe(ArrowKeyState.Right);
            expect(result).toBeDefined();
        });

        it('should return undefined for invalid key', () => {
            const result = component['findKeyDirection']('invalid');
            expect(result).toBeUndefined();
        });
    });

    describe('setAccessibleTiles', () => {
        it('should call getAccessibleTiles and set accessible tiles', () => {
            component['accessibleTiles'] = [];
            const accessibleTiles: GameTile[] = [gameTile(0, 1, TileType.Ice), gameTile(1, 0, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            expect(component['accessibleTiles']).toEqual([]);
            component['setAccessibleTiles']();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
        });
    });

    describe('onRightClick', () => {
        let mockEvent: MouseEvent;
        let mockTarget: HTMLElement;

        beforeEach(() => {
            mockTarget = document.createElement('div');
            const gridTile = document.createElement('mat-grid-tile');
            gridTile.id = 'tile-1';
            mockTarget.appendChild(gridTile);

            mockEvent = {
                preventDefault: jasmine.createSpy(),
                target: gridTile
            } as unknown as MouseEvent;

            component['board'] = { tiles: [] };
        });

        it('should prevent default context menu', () => {
            component.onRightClick(mockEvent);

            expect(mockEvent.preventDefault).toHaveBeenCalled();
        });

        it('should call handleDebugJump', () => {
            component.onRightClick(mockEvent);

            expect(mockCoordinator.handleDebugJump).toHaveBeenCalledWith(
                'tile-1',
            );
        });
        it('should return early if id is not found', () => {
            const mockEventNoId = {
                preventDefault: jasmine.createSpy(),
                target: document.createElement('div')
            } as unknown as MouseEvent;

            component.onRightClick(mockEventNoId);

            expect(mockEventNoId.preventDefault).toHaveBeenCalled();
            expect(mockCoordinator.handleDebugJump).not.toHaveBeenCalled();
        });
    });


    describe('setupSubscriptions', () => {
        it('should subscribe to board$ and update board, accessible tiles, and check turn end', () => {
            const mockBoard = { tiles: [gameTile(0, 0, TileType.Moon)] };
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            component['setupSubscriptions']();

            board$.next(mockBoard);

            expect(component['board']).toEqual(mockBoard);
            expect(mockCoordinator.getAccessibleTiles).toHaveBeenCalled();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
            expect(mockCoordinator.handleIfTurnShouldEnd).toHaveBeenCalledWith(accessibleTiles);
        });

        it('should subscribe to isDebugMode$ and update accessible tiles and check turn end', () => {
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            component['setupSubscriptions']();

            isDebugMode$.next(true);

            expect(mockCoordinator.getAccessibleTiles).toHaveBeenCalled();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
            expect(mockCoordinator.handleIfTurnShouldEnd).toHaveBeenCalledWith(accessibleTiles);
        });

        it('should subscribe to playerMoved$ and update accessible tiles and check turn end', () => {
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            component['setupSubscriptions']();

            playerMoved$.next();

            expect(mockCoordinator.getAccessibleTiles).toHaveBeenCalled();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
            expect(mockCoordinator.handleIfTurnShouldEnd).toHaveBeenCalledWith(accessibleTiles);
        });

        it('should subscribe to doorToggled$ and check turn end', () => {
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];
            component['accessibleTiles'] = accessibleTiles;

            component['setupSubscriptions']();

            doorToggled$.next();

            expect(mockCoordinator.handleIfTurnShouldEnd).toHaveBeenCalledWith(accessibleTiles);
        });

        it('should subscribe to turnStarted$ and update accessible tiles', () => {
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            component['setupSubscriptions']();

            turnStarted$.next();

            expect(mockCoordinator.getAccessibleTiles).toHaveBeenCalled();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
        });

        it('should subscribe to turnEnded$ and update accessible tiles', () => {
            const accessibleTiles: GameTile[] = [gameTile(1, 1, TileType.Sky)];

            mockCoordinator.getAccessibleTiles.and.returnValue(accessibleTiles);

            component['setupSubscriptions']();

            turnEnded$.next();

            expect(mockCoordinator.getAccessibleTiles).toHaveBeenCalled();
            expect(component['accessibleTiles']).toEqual(accessibleTiles);
        });

        it('should add all subscriptions to the subscriptions object', () => {
            spyOn(component['subscriptions'], 'add');

            component['setupSubscriptions']();

            const nSubscriptions = 6;
            expect(component['subscriptions'].add).toHaveBeenCalledTimes(nSubscriptions);
        });
    });
});