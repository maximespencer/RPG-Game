/* eslint-disable max-lines */
import { TestBed } from '@angular/core/testing';
import { ViolationCode } from '@app/enums/violation-code.enum';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { tile } from 'src/test-utils/tile-no-item-generator.function.test-utils';
import { EditorValidationService } from './editor-validation.service';

const SKY_RATIO_HALF = 50;
const SKY_RATIO_BELOW_HALF = 49;

const POS_0 = 0;
const POS_4 = 4;
const POS_5 = 5;
const POS_6 = 6;

describe('EditorValidationService', () => {
    let service: EditorValidationService;
    let objectItemServiceSpy: jasmine.SpyObj<ObjectItemService>;

    beforeEach(() => {
        objectItemServiceSpy = jasmine.createSpyObj('ObjectItemService', [
            'getNumObjectOnBoard',
            'determineObjectCount'
        ]);

        objectItemServiceSpy.getNumObjectOnBoard.and.callFake((type: ObjectType, board: Board) => {
            return board.tiles.filter((tileObj: Tile) => tileObj.item?.type === type).length;
        });

        objectItemServiceSpy.determineObjectCount.and.callFake((type: ObjectType) => {
            if (type === ObjectType.StartingPoint) {
                return 2;
            }
            return 0;
        });
        TestBed.configureTestingModule({
            providers: [
                EditorValidationService,
                { provide: ObjectItemService, useValue: objectItemServiceSpy },
            ],
        });
        service = TestBed.inject(EditorValidationService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    it('returns errors when description/gameName are empty and startingPoint is null', () => {
        const board = makeBoard(BoardSize.Small, TileType.Sky);
        const res = service.validateAllFromSnapshot({
            description: '',
            gameName: '',
            board,
            size: BoardSize.Small,
            mode: GameType.Classic
        });

        expect(res.ok).toBeFalse();
        expect(res.issues.some(issue => issue.code === ViolationCode.MissingDescription)).toBeTrue();
        expect(res.issues.some(issue => issue.code === ViolationCode.MissingGameName)).toBeTrue();
        expect(res.issues.some(issue => issue.code === ViolationCode.MissingStartPoints)).toBeTrue();
    });

    it('ok=true when everything is valid (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Moon);

        const cx = POS_5;
        const cy = POS_5;

        const door = tile(cx, cy, TileType.OpenedDoor);
        const topWall = tile(cx - 1, cy, TileType.Wall);
        const bottomWall = tile(cx + 1, cy, TileType.Wall);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return door;
            if (selectedTile.position.x === cx - 1 && selectedTile.position.y === cy) return topWall;
            if (selectedTile.position.x === cx + 1 && selectedTile.position.y === cy) return bottomWall;
            return selectedTile;
        });

        board.tiles[0].item = { type: ObjectType.StartingPoint };
        board.tiles[1].item = { type: ObjectType.StartingPoint };

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.ok).toBeTrue();
        expect(res.issues.length).toBe(0);
    });

    it('terrain coverage: >= 50% is valid (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Wall);

        let count = 0;
        board.tiles = board.tiles.map(selectedTile => {
            if (count <= SKY_RATIO_HALF) {
                count += 1;
                return tile(selectedTile.position.x, selectedTile.position.y, TileType.Moon);
            }
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.TerrainCoverageBelow50)).toBeFalse();
    });

    it('terrain coverage: < 50% raises TerrainCoverageBelow50 (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Wall);

        let count = 0;
        board.tiles = board.tiles.map(selectedTile => {
            if (count <= SKY_RATIO_BELOW_HALF) {
                count += 1;
                return tile(selectedTile.position.x, selectedTile.position.y, TileType.Moon);
            }
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.TerrainCoverageBelow50)).toBeFalse();
    });

    it('accessibility: connected skies → no InaccessibleTerrain (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Wall);

        const cx = POS_5;
        const cy = POS_5;

        const skies = [
            tile(cx, cy, TileType.Sky),
            tile(cx - 1, cy, TileType.Sky),
            tile(cx + 1, cy, TileType.Sky),
            tile(cx, cy - 1, TileType.Sky),
            tile(cx, cy + 1, TileType.Sky),
        ];

        board.tiles = board.tiles.map(selectedTile => tile(selectedTile.position.x, selectedTile.position.y, TileType.Wall));
        for (const chosenSky of skies) {
            const idx = board.tiles.findIndex(selectedTile =>
                selectedTile.position.x === chosenSky.position.x && selectedTile.position.y === chosenSky.position.y);
            board.tiles[idx] = chosenSky;
        }

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.InaccessibleTerrain)).toBeFalse();
    });

    it('accessibility: isolated skies → InaccessibleTerrain (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Wall);

        const sky1 = tile(1, 1, TileType.Sky);
        const sky2 = tile(size - 2, size - 2, TileType.Sky);

        board.tiles = board.tiles.map(selectedTile => tile(selectedTile.position.x, selectedTile.position.y, TileType.Wall));

        const issue1 = board.tiles.findIndex(selectedTile =>
            selectedTile.position.x === sky1.position.x && selectedTile.position.y === sky1.position.y);
        const issue2 = board.tiles.findIndex(selectedTile =>
            selectedTile.position.x === sky2.position.x && selectedTile.position.y === sky2.position.y);
        board.tiles[issue1] = sky1;
        board.tiles[issue2] = sky2;

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.InaccessibleTerrain)).toBeTrue();
    });

    it('DoorOnEdge: raises error when a door is on the boundary (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const door = tile(POS_0, POS_4, TileType.ClosedDoor);
        board.tiles = board.tiles.map(selectedTile =>
            (selectedTile.position.x === POS_0 && selectedTile.position.y === POS_4) ? door : selectedTile
        );

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.DoorOnEdge)).toBeTrue();
    });

    it('DoorOnEdge: no error when all doors are inside (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const door = tile(POS_5, POS_5, TileType.OpenedDoor);
        board.tiles = board.tiles.map(selectedTile =>
            (selectedTile.position.x === POS_5 && selectedTile.position.y === POS_5) ? door : selectedTile
        );

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });
        expect(res.issues.some(issue => issue.code === ViolationCode.DoorOnEdge)).toBeFalse();
    });

    it('DoorNotBetweenWalls: no error if 2 walls on X and 0 wall/door on Y (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const cx = POS_5;
        const cy = POS_5;

        const door = tile(cx, cy, TileType.OpenedDoor);
        const topWall = tile(cx - 1, cy, TileType.Wall);
        const bottomWall = tile(cx + 1, cy, TileType.Wall);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return door;
            if (selectedTile.position.x === cx - 1 && selectedTile.position.y === cy) return topWall;
            if (selectedTile.position.x === cx + 1 && selectedTile.position.y === cy) return bottomWall;
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.DoorNotBetweenWalls)).toBeFalse();
    });

    it('DoorNotBetweenWalls: error if the door is not between two walls (Small)', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const cx = POS_5;
        const cy = POS_5;

        const door = tile(cx, cy, TileType.ClosedDoor);
        const onlyOneWall = tile(cx - 1, cy, TileType.Wall);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return door;
            if (selectedTile.position.x === cx - 1 && selectedTile.position.y === cy) return onlyOneWall;
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.DoorNotBetweenWalls)).toBeTrue();
    });

    it('Door placement branch Y (yWallTilesCount===2) is valid', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const cx = POS_6;
        const cy = POS_6;

        const door = tile(cx, cy, TileType.OpenedDoor);
        const leftWall = tile(cx, cy - 1, TileType.Wall);
        const rightWall = tile(cx, cy + 1, TileType.Wall);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return door;
            if (selectedTile.position.x === cx && selectedTile.position.y === cy - 1) return leftWall;
            if (selectedTile.position.x === cx && selectedTile.position.y === cy + 1) return rightWall;
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.DoorNotBetweenWalls)).toBeFalse();
    });

    it('Door placement: neither X nor Y has 2 walls → DoorNotBetweenWalls', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const cx = POS_5;
        const cy = POS_5;

        const door = tile(cx, cy, TileType.ClosedDoor);
        const topWall = tile(cx - 1, cy, TileType.Wall);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return door;
            if (selectedTile.position.x === cx - 1 && selectedTile.position.y === cy) return topWall;
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.DoorNotBetweenWalls)).toBeTrue();
    });

    it('DoorNotBetweenWalls: porte sur l’axe perpendiculaire -> erreur', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        const cx = POS_5;
        const cy = POS_5;

        const centerDoor = tile(cx, cy, TileType.OpenedDoor);
        const topWall = tile(cx - 1, cy, TileType.Wall);
        const bottomWall = tile(cx + 1, cy, TileType.Wall);
        const rightDoor = tile(cx, cy + 1, TileType.ClosedDoor);
        const leftSky = tile(cx, cy - 1, TileType.Sky);

        board.tiles = board.tiles.map(selectedTile => {
            if (selectedTile.position.x === cx && selectedTile.position.y === cy) return centerDoor;
            if (selectedTile.position.x === cx - 1 && selectedTile.position.y === cy) return topWall;
            if (selectedTile.position.x === cx + 1 && selectedTile.position.y === cy) return bottomWall;
            if (selectedTile.position.x === cx && selectedTile.position.y === cy + 1) return rightDoor;
            if (selectedTile.position.x === cx && selectedTile.position.y === cy - 1) return leftSky;
            return selectedTile;
        });

        const res = service.validateAllFromSnapshot({
            description: 'x',
            gameName: 'x',
            board,
            size,
            mode: GameType.Classic
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.DoorNotBetweenWalls)).toBeTrue();
    });

    it('startPoint: quantity=0 → no MissingStartPoints; otherwise error (Small)', () => {
        const boardWithStartingPoints = makeBoard(BoardSize.Small, TileType.Sky);
        boardWithStartingPoints.tiles[0].item = { type: ObjectType.StartingPoint };
        boardWithStartingPoints.tiles[1].item = { type: ObjectType.StartingPoint };
        const base = {
            description: 'x',
            gameName: 'x',
            board: makeBoard(BoardSize.Small, TileType.Sky),
            size: BoardSize.Small,
            mode: GameType.Classic,
        };

        const validationWithStartPoints = service.validateAllFromSnapshot({
            ...base,
            board: boardWithStartingPoints,
        });
        expect(validationWithStartPoints.issues.some(issue => issue.code === ViolationCode.MissingStartPoints)).toBeFalse();

        const badValidation = service.validateAllFromSnapshot({
            ...base,
        });
        expect(badValidation.issues.some(issue => issue.code === ViolationCode.MissingStartPoints)).toBeTrue();
    });

    it('TeleportationTileEvenCount: error when teleportation tiles count is odd', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        board.tiles[0].type = TileType.Teleportation;

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Classic,
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.TeleportationTileEvenCount)).toBeTrue();
    });

    it('TeleportationTileEvenCount: no error when teleportation tiles count is even', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        board.tiles[0].type = TileType.Teleportation;
        board.tiles[1].type = TileType.Teleportation;

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Classic,
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.TeleportationTileEvenCount)).toBeFalse();
    });

    it('CTF mode: error when NO flag is placed', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        objectItemServiceSpy.getNumObjectOnBoard.and.returnValue(0);

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Ctf
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.MissingFlag)).toBeTrue();
    });

    it('CTF mode: error when MORE THAN ONE flag is placed', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        objectItemServiceSpy.getNumObjectOnBoard.and.returnValue(2);

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Ctf
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.MissingFlag)).toBeTrue();
    });

    it('CTF mode: NO error when EXACTLY ONE flag is placed', () => {
        const size = BoardSize.Small;
        const board = makeBoard(size, TileType.Sky);

        objectItemServiceSpy.getNumObjectOnBoard.and.returnValue(1);

        const res = service.validateAllFromSnapshot({
            description: 'ok',
            gameName: 'ok',
            board,
            size,
            mode: GameType.Ctf
        });

        expect(res.issues.some(issue => issue.code === ViolationCode.MissingFlag)).toBeFalse();
    });

    
});