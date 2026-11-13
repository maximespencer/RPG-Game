/* eslint-disable @typescript-eslint/no-magic-numbers -- Tile positions and pair indices describe the editor scenarios. */
import { TestBed } from '@angular/core/testing';
import { TileApplicationType } from '@app/enums/tile-application-types.enum';
import { EditorService } from '@app/services/editor-service/editor.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileApplicationService } from '@app/services/tile-application/tile-application.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Board } from '@common/interfaces/board.interface';
import { Tile } from '@common/interfaces/tile.interface';
import { makeBoard } from 'src/test-utils/make-board.function.test-utils';
import { AdvancedEditorService } from './advanced-editor.service';

describe('Teleportation pair indices', () => {
    let board: Board;
    let advanced: AdvancedEditorService;
    let application: TileApplicationService;

    beforeEach(() => {
        board = makeBoard(BoardSize.Small, TileType.Sky);
        TestBed.configureTestingModule({
            providers: [
                { provide: EditorService, useValue: { board } },
                { provide: ObjectItemService, useValue: jasmine.createSpyObj('ObjectItemService', ['increaseObjectCount', 'decreaseObjectCount']) },
            ],
        });
        advanced = TestBed.inject(AdvancedEditorService);
        application = TestBed.inject(TileApplicationService);
    });

    function place(first: number, second?: number): Tile {
        application.setActiveTile(TileType.Teleportation);
        application.replaceTile(board.tiles[first], TileApplicationType.Click);
        if (second !== undefined) application.replaceTile(board.tiles[second], TileApplicationType.Click);
        return board.tiles[first];
    }

    it('reuses a deleted index without duplicating a surviving pair', () => {
        const first = place(0, 1);
        const second = place(2, 3);
        const third = place(4, 5);
        application.removeTile(first);
        const replacement = place(6, 7);

        expect(replacement.teleportationData?.pairIndex).toBe(1);
        expect(second.teleportationData?.pairIndex).toBe(2);
        expect(third.teleportationData?.pairIndex).toBe(3);
        expect(board.tiles[7].teleportationData?.sharedId).toBe(replacement.teleportationData?.sharedId);
    });

    it('reuses the middle index after repeated removal and replacement', () => {
        place(0, 1);
        place(2, 3);
        place(4, 5);
        for (let repeat = 0; repeat < 3; repeat++) {
            application.removeTile(board.tiles[2]);
            expect(place(2, 3).teleportationData?.pairIndex).toBe(2);
        }
        expect(board.tiles[4].teleportationData?.pairIndex).toBe(3);
    });

    it('reuses both free indices after deleting multiple pairs', () => {
        place(0, 1);
        place(2, 3);
        const surviving = place(4, 5);
        application.removeTile(board.tiles[0]);
        application.removeTile(board.tiles[2]);
        expect(place(6, 7).teleportationData?.pairIndex).toBe(1);
        expect(place(8, 9).teleportationData?.pairIndex).toBe(2);
        expect(surviving.teleportationData?.pairIndex).toBe(3);
    });

    it('releases cancelled first endpoints and their metadata', () => {
        for (let repeat = 0; repeat < 3; repeat++) {
            const pending = place(0);
            application.setActiveTile(TileType.Wall);
            expect(pending.type).toBe(TileType.Sky);
            expect(pending.teleportationData).toBeUndefined();
        }
        expect(place(0, 1).teleportationData?.pairIndex).toBe(1);
    });

    it('reads existing indices from the board after the editor is reset', () => {
        place(0, 1);
        place(2, 3);
        advanced.resetTeleportationPairCounter();
        expect(place(4, 5).teleportationData?.pairIndex).toBe(3);
    });

    it('removes a completed pair without cancelling another pending pair', () => {
        const first = place(0, 1);
        const pending = place(2);
        application.removeTile(first);
        application.replaceTile(board.tiles[3], TileApplicationType.Click);

        expect(board.tiles[0].teleportationData).toBeUndefined();
        expect(board.tiles[1].teleportationData).toBeUndefined();
        expect(board.tiles[3].teleportationData?.sharedId).toBe(pending.teleportationData?.sharedId);
        expect(board.tiles[3].teleportationData?.pairIndex).toBe(pending.teleportationData?.pairIndex);
    });
});
