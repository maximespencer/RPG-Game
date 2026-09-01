import { TestBed } from '@angular/core/testing';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Tile } from '@common/interfaces/tile.interface';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { EditorValidationService } from './editor-validation.service';

const POS_0 = 0;
const POS_3 = 3;
const POS_4 = 4;

type Internals = {
    mapPositionTile(tiles: Tile[]): Map<string, Tile>;
    vec2ToString(v: { x: number; y: number }): string;
    dfs(
        start: Tile,
        size: BoardSize,
        positionTileMap: Map<string, Tile>,
        visitedList?: string[]
    ): string[];
};

describe('EditorValidationService – dfs helpers', () => {
    let service: EditorValidationService;
    let mockObjectItemService: {
        getNumStartingPointsOnBoard: jasmine.Spy;
        determineObjectCount: jasmine.Spy;
    };

    beforeEach(() => {

        mockObjectItemService = {
            getNumStartingPointsOnBoard: jasmine.createSpy('getNumStartingPointsOnBoard'),
            determineObjectCount: jasmine.createSpy('determineObjectCount'),
        };

        TestBed.configureTestingModule({
            providers: [
                EditorValidationService,
                { provide: ObjectItemService, useValue: mockObjectItemService }
            ]
        });
        service = TestBed.inject(EditorValidationService);
    });

    it('dfs: early return when current tile is already in visitedList', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const startMaybe = board.tiles.find(
            (t) => t.position.x === POS_3 && t.position.y === POS_4
        );
        expect(startMaybe).toBeDefined();
        if (!startMaybe) throw new Error('start tile not found');
        const start: Tile = startMaybe;

        const svc = service as unknown as Internals;
        const positionTileMap = svc.mapPositionTile(board.tiles);
        const key = svc.vec2ToString(start.position);

        const visitedBefore = [key];
        const result = svc.dfs(start, size, positionTileMap, [...visitedBefore]);

        expect(result).toEqual(visitedBefore);
        expect(result.length).toBe(1);
    });

    it('dfs: non-visited path explores and adds current tile', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const startMaybe = board.tiles.find(
            (t) => t.position.x === POS_0 && t.position.y === POS_0
        );
        expect(startMaybe).toBeDefined();
        if (!startMaybe) throw new Error('start tile not found');
        const start: Tile = startMaybe;

        const svc = service as unknown as Internals;
        const positionTileMap = svc.mapPositionTile(board.tiles);
        const key = svc.vec2ToString(start.position);

        const result = svc.dfs(start, size, positionTileMap, []);
        expect(result.includes(key)).toBeTrue();
    });
});
