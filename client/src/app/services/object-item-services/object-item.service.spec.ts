import { TestBed } from '@angular/core/testing';

import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OBJECT_IMAGES_PATHS } from '@app/utils/object-image-paths';
import { objectDescriptions } from '@common/constants/object-descriptions.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectQuantity } from '@common/enums/object-quantity.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { skip, take } from 'rxjs';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { ObjectItemService } from './object-item.service';
import { GameBoard } from '@common/interfaces/game-board.interface';


const OBJECT_COUNT = 3;

describe('ObjectItemService', () => {
    let service: ObjectItemService;
    let httpMock: HttpTestingController;

    const newBoardSize: BoardSize = BoardSize.Medium;
    const newGameType: GameType = GameType.Ctf;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withInterceptorsFromDi()), provideHttpClientTesting(),
                ObjectItemService,
            ],
        });

        httpMock = TestBed.inject(HttpTestingController);
        service = TestBed.inject(ObjectItemService);
    });

    afterEach(() => {
        httpMock.verify();
        service.resetObjectCounter(newBoardSize, newGameType);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('should reset board size and gameType to mapStorage values', () => {
        service.resetObjectCounter(newBoardSize, newGameType);

        expect(service['boardSize']).toBe(newBoardSize);
        expect(service['gameType']).toBe(newGameType);
    });

    it('should return the correct image path for an object', () => {
        const imagePath = service.getObjectImage(ObjectType.HealingSanctuary);
        expect(imagePath).toBe(OBJECT_IMAGES_PATHS[ObjectType.HealingSanctuary]);
    });

    it('should return the correct description for all object types', () => {
        const objectDescription = service.getObjectDescription(ObjectType.Shuttle);
        expect(objectDescription).toBe(objectDescriptions[ObjectType.Shuttle]);
    });

    it('should update object counter with the new count of an object', (done) => {
        const FLAGS_QUANTITY = 5;

        service.objectCounter$
            .pipe(skip(1), take(1))
            .subscribe((map) => {
                expect(map.get(ObjectType.Flag)).toBe(FLAGS_QUANTITY);
                done();
            });

        (service as ObjectItemService)['setObjectCount'](ObjectType.Flag, FLAGS_QUANTITY);
    });

    it('should set the max object counts for all object types', () => {
        service['boardSize'] = newBoardSize;
        service['gameType'] = newGameType;
        (service as unknown as { initiateObjectCountMax: () => void }).initiateObjectCountMax();

        const counterMap = service['objectCounterSubject'].value;

        expect(counterMap.get(ObjectType.Flag)).toBe(ObjectQuantity.FlagQuantityCtf);
        expect(counterMap.get(ObjectType.FightSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium);
        expect(counterMap.get(ObjectType.HealingSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium);
        expect(counterMap.get(ObjectType.Shuttle)).toBe(ObjectQuantity.DefaultQuantityMedium);
        expect(counterMap.get(ObjectType.StartingPoint)).toBe(ObjectQuantity.StartingPointQuantityMedium);
    });

    it('should set the flag to 0 if classic game', () => {
        service['gameType'] = GameType.Classic;
        (service as unknown as { initiateObjectCountMax: () => void }).initiateObjectCountMax();
        const counterMap = service['objectCounterSubject'].value;

        expect(counterMap.get(ObjectType.Flag)).toBe(ObjectQuantity.FlagQuantityNormal);
    });

    it('should set max counts then decrease counts for items on the board', () => {
        service['boardSize'] = newBoardSize;
        service['gameType'] = newGameType;
        const board: Board = {
            tiles: [
                { item: { type: ObjectType.Shuttle }, type: TileType.Ice, position: { x: 1, y: 0 } },
                { item: { type: ObjectType.StartingPoint }, type: TileType.Sky, position: { x: 1, y: 2 } },
                { item: null, type: TileType.Moon, position: { x: 1, y: 3 } }
            ],
        };

        service.initiateObjectCount(board);
        const counterMap = service['objectCounterSubject'].value;

        expect(counterMap.get(ObjectType.Flag)).toBe(ObjectQuantity.FlagQuantityCtf);
        expect(counterMap.get(ObjectType.FightSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium);
        expect(counterMap.get(ObjectType.HealingSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium);
        expect(counterMap.get(ObjectType.Shuttle)).toBe(ObjectQuantity.DefaultQuantityMedium - 1);
        expect(counterMap.get(ObjectType.StartingPoint)).toBe(ObjectQuantity.StartingPointQuantityMedium - 1);
    });

    it('should decrease the count of an object by 1', () => {
        service['boardSize'] = newBoardSize;
        service['gameType'] = newGameType;
        (service as unknown as { initiateObjectCountMax: () => void }).initiateObjectCountMax();
        service.decreaseObjectCount(ObjectType.FightSanctuary);
        service.decreaseObjectCount(ObjectType.Shuttle);
        service.decreaseObjectCount(ObjectType.Shuttle);

        const counterMap = service['objectCounterSubject'].value;
        expect(counterMap.get(ObjectType.FightSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium - 1);
        expect(counterMap.get(ObjectType.Shuttle)).toBe(ObjectQuantity.DefaultQuantityMedium - 2);

    });

    it('should increase the count of an object by 1', () => {
        service['boardSize'] = newBoardSize;
        service['gameType'] = newGameType;

        const privateService = service as unknown as {
            initiateObjectCountMax: () => void;
            setObjectCount: (type: ObjectType, value: number) => void;
        };
        privateService.initiateObjectCountMax();
        privateService.setObjectCount(ObjectType.FightSanctuary, ObjectQuantity.DefaultQuantityLarge - OBJECT_COUNT);
        privateService.setObjectCount(ObjectType.StartingPoint, ObjectQuantity.StartingPointQuantityLarge - 1);
        service.increaseObjectCount(ObjectType.FightSanctuary);
        service.increaseObjectCount(ObjectType.StartingPoint);

        const counterMap = service['objectCounterSubject'].value;
        expect(counterMap.get(ObjectType.FightSanctuary)).toBe(ObjectQuantity.DefaultQuantityLarge - 2);
        expect(counterMap.get(ObjectType.StartingPoint)).toBe(ObjectQuantity.StartingPointQuantityLarge);
    });
    it('should decrease the count of a sanctuary group only once', () => {
        service['boardSize'] = newBoardSize;
        service['gameType'] = newGameType;

        const sanctuaryId = 'sanctuary-1';
        const board: Board = {
            tiles: [
                { type: TileType.Moon, position: { x: 0, y: 0 }, item: { type: ObjectType.FightSanctuary, sanctuaryId } },
                { type: TileType.Moon, position: { x: 0, y: 1 }, item: { type: ObjectType.FightSanctuary, sanctuaryId } },
                { type: TileType.Moon, position: { x: 1, y: 0 }, item: { type: ObjectType.FightSanctuary, sanctuaryId } },
                { type: TileType.Moon, position: { x: 1, y: 1 }, item: { type: ObjectType.FightSanctuary, sanctuaryId } },
                { type: TileType.Sky, position: { x: 2, y: 2 }, item: { type: ObjectType.Shuttle } },
            ]
        };

        (service as unknown as { initiateObjectCountMax: () => void }).initiateObjectCountMax();

        service.initiateObjectCount(board);

        const counterMap = service['objectCounterSubject'].value;

        expect(counterMap.get(ObjectType.FightSanctuary)).toBe(ObjectQuantity.DefaultQuantityMedium - 1);
        expect(counterMap.get(ObjectType.Shuttle)).toBe(ObjectQuantity.DefaultQuantityMedium - 1);
    });

    it('should get number of an object type on the board', () => {
        const board = makeBoard(BoardSize.Small, TileType.Moon);
        board.tiles[68].item = { type: ObjectType.HealingSanctuary };

        expect(service.getNumObjectOnBoard(ObjectType.HealingSanctuary, board)).toEqual(1);
    });

    it('should correctly count object occurrences on a GameBoard using reduce', () => {
        const board: GameBoard = {
            tiles: [
                {
                    type: TileType.Moon,
                    position: { x: 0, y: 0 },
                    items: [
                        { type: ObjectType.Shuttle },
                        { type: ObjectType.HealingSanctuary }
                    ]
                },
                {
                    type: TileType.Moon,
                    position: { x: 0, y: 1 },
                    items: [
                        { type: ObjectType.Shuttle }
                    ]
                },
                {
                    type: TileType.Moon,
                    position: { x: 1, y: 0 },
                    items: []
                }
            ]
        };
    
        const countShuttles = service.getNumObjectOnGameBoard(ObjectType.Shuttle, board);
        const countHealing = service.getNumObjectOnGameBoard(ObjectType.HealingSanctuary, board);
    
        expect(countShuttles).toBe(2);             
        expect(countHealing).toBe(1);             
    });
});