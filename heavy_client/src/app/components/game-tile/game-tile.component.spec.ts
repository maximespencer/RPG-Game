import { Overlay, OverlayRef } from '@angular/cdk/overlay';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { OBJECT_IMAGES_PATHS } from '@app/utils/object-image-paths';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { MOCK_PLAYERS } from '@common/test-utils/mock-players.const.test-utils';
import { GameTileComponent } from './game-tile.component';

describe('GameTileComponent', () => {
    let component: GameTileComponent;
    let fixture: ComponentFixture<GameTileComponent>;
    let tileElement: HTMLElement;
    let mockTileService: jasmine.SpyObj<TileService>;
    let mockObjectItemService: jasmine.SpyObj<ObjectItemService>;
    let mockCoordinator: jasmine.SpyObj<GameCoordinatorService>;

    let mockOverlayRef: jasmine.SpyObj<OverlayRef>;
    let mockOverlay: jasmine.SpyObj<Overlay>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let mockComponentRef: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let mockPositionStrategy: any;

    const mockTile: GameTile = {
        type: TileType.Sky,
        position: { x: 0, y: 0 },
        items: [],
        player: MOCK_PLAYERS.player1
    };

    beforeEach(async () => {
        mockTileService = jasmine.createSpyObj('TileService', ['getAvatarUrl', 'getTileImage', 'isTileOccupied']);
        mockObjectItemService = jasmine.createSpyObj('ObjectItemService', ['getObjectImage']);
        mockCoordinator = jasmine.createSpyObj('GameCoordinatorService', ['handleActionOnTile']);

        mockComponentRef = {
            instance: { tile: null },
            destroy: jasmine.createSpy('destroy'),
        };

        mockOverlayRef = jasmine.createSpyObj('OverlayRef', ['dispose', 'attach', 'detach']);
        mockOverlayRef.attach.and.returnValue(mockComponentRef);

        mockPositionStrategy = {
            flexibleConnectedTo: jasmine.createSpy('flexibleConnectedTo'),
            withPositions: jasmine.createSpy('withPositions')
        };

        mockPositionStrategy.flexibleConnectedTo.and.returnValue(mockPositionStrategy);
        mockPositionStrategy.withPositions.and.returnValue(mockPositionStrategy);

        mockOverlay = jasmine.createSpyObj('Overlay', ['position', 'create']);
        const mockScrollStrategy = {};
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (mockOverlay as any).scrollStrategies = {
            close: jasmine.createSpy('close').and.returnValue(mockScrollStrategy),
        };

        mockOverlay.position.and.returnValue(mockPositionStrategy);
        mockOverlay.create.and.returnValue(mockOverlayRef);

        await TestBed.configureTestingModule({
            providers: [
                { provide: Overlay, useValue: mockOverlay },
                { provide: TileService, useValue: mockTileService },
                { provide: ObjectItemService, useValue: mockObjectItemService },
                { provide: GameCoordinatorService, useValue: mockCoordinator },
            ],
            schemas: [NO_ERRORS_SCHEMA]
        }).compileComponents();

        fixture = TestBed.createComponent(GameTileComponent);
        component = fixture.componentInstance;
        component['overlay'] = mockOverlay;
        component.tile = mockTile;
        tileElement = document.createElement('div');
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should get avatarUrl image', () => {
        mockTileService.getAvatarUrl.and.returnValue(AvatarEnum.Avatar10);
        expect(component['getAvatarImage'](mockTile)).toBe(AvatarEnum.Avatar10);
    });

    describe('my player marker', () => {
        const setMyPlayer = (player: unknown) =>
            Object.defineProperty(mockCoordinator, 'myPlayer', { get: () => player, configurable: true });
        const marker = () => fixture.nativeElement.querySelector('[data-testid="my-player-marker"]');

        it('shows the marker on the tile holding our player', () => {
            setMyPlayer(MOCK_PLAYERS.player1);
            fixture.detectChanges();
            expect(marker()).toBeTruthy();
        });

        it('hides the marker on another player', () => {
            setMyPlayer(MOCK_PLAYERS.player2);
            fixture.detectChanges();
            expect(marker()).toBeNull();
        });

        it('hides the marker before our player is known', () => {
            setMyPlayer(undefined);
            fixture.detectChanges();
            expect(marker()).toBeNull();
        });
    });

    describe('onTileRightClick', () => {

        beforeEach(() => {
            Object.defineProperty(mockCoordinator, 'isDebugMode', {
                get: () => false,
                configurable: true,
            });

            Object.defineProperty(mockCoordinator, 'isMyTurn', {
                get: () => false,
                configurable: true,
            });
        });

        it('should prevent default and create info menu on right click', () => {
            const event = new MouseEvent('contextmenu', { bubbles: true });
            spyOn(event, 'preventDefault');

            component['onTileRightClick'](event, tileElement);

            expect(event.preventDefault).toHaveBeenCalled();
            expect(mockOverlay.position).toHaveBeenCalled();
            expect(mockOverlay.create).toHaveBeenCalled();
            expect(mockOverlayRef.attach).toHaveBeenCalled();
        });

        it('should dispose existing overlay before creating new one', () => {
            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);
            mockOverlayRef.dispose.calls.reset();
            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);
            expect(mockOverlayRef.dispose).toHaveBeenCalled();
        });

        it('should set tile on component instance', () => {
            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);
            expect(mockComponentRef.instance.tile).toBe(mockTile);
        });

        it('should detach overlay after timeout', fakeAsync(() => {
            const timeout = 2000;
            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);
            expect(mockOverlayRef.dispose).not.toHaveBeenCalled();
            tick(timeout);
            expect(mockOverlayRef.dispose).toHaveBeenCalled();
        }));

        it('should create overlay with correct position strategy', () => {
            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);
            expect(mockPositionStrategy.flexibleConnectedTo).toHaveBeenCalledWith(tileElement);
            expect(mockPositionStrategy.withPositions).toHaveBeenCalled();
        });

        it('should not createInfo menu if debug mode and my turn', () => {
            Object.defineProperty(mockCoordinator, 'isDebugMode', {
                get: () => true,
                configurable: true,
            });

            Object.defineProperty(mockCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const createMenuSpy = spyOn<any>(component as any, 'createInfoMenu');

            component['onTileRightClick'](new MouseEvent('contextmenu'), tileElement);

            expect(createMenuSpy).not.toHaveBeenCalled();
        });
    });

    describe('onTileLeftClick', () => {
        it('should call hasHandledActionRequest', () => {
            mockCoordinator.handleActionOnTile.and.returnValue();
            component['onTileLeftClick']();

            expect(mockCoordinator.handleActionOnTile).toHaveBeenCalledWith(mockTile);
        });
    });
    describe('getItemImage', () => {

        it('should call getObjectImage from objectItemService if tile has an item', () => {
            component.tile.items = [{ type: ObjectType.Flag }];
            mockObjectItemService.getObjectImage.and.returnValue(OBJECT_IMAGES_PATHS.Flag);

            const result = component['getItemImage'](component.tile.items[0]);

            expect(mockObjectItemService.getObjectImage).toHaveBeenCalledWith(ObjectType.Flag);
            expect(result).toBe(OBJECT_IMAGES_PATHS.Flag);
        });

    });

    describe('getTeleportationBadge', () => {
        const mockOverwrittenTile: GameTile = {
            type: TileType.Sky,
            position: { x: 5, y: 5 },
            items: [],
            player: undefined
        };
    
        it('should return pairIndex when teleportationData exists', () => {
            component.tile = {
                ...mockTile,
                teleportationData: { 
                    sharedId: '2',
                    pairIndex: 1,
                    overWrittenTile: mockOverwrittenTile
                }
            };
    
            const result = component.getTeleportationBadge();
            expect(result).toBe(1);
        });
    
        it('should return null when teleportationData is undefined', () => {
            component.tile = {
                ...mockTile,
                teleportationData: undefined
            };
    
            const result = component.getTeleportationBadge();
            expect(result).toBeNull();
        });
    });
    
});

