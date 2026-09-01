import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from './make-board.function.test-utils';

export const mockGameSinglePlayer = (): Game => {
        const board = makeGameBoard(BoardSize.Small, TileType.Sky);
        board.tiles[10].items.push({ type: ObjectType.StartingPoint });

        return {
                roomId: 'room-single',
                mapId: 'map-single',
                players: [mockPlayers[0]],
                currPlayer: mockPlayers[0],
                board,
                maxPlayers: 1,
                isLocked: false,
                boardSize: BoardSize.Small,
                isDebug: false,
                gameMode: GameType.Classic,
                sanctuaryStates: {}
        };
};

export const mockGameMultiPlayer = (): Game => {
        const board = makeGameBoard(BoardSize.Medium, TileType.Sky);
        board.tiles[5].items.push({ type: ObjectType.StartingPoint });
        board.tiles[15].items.push({ type: ObjectType.StartingPoint });
        board.tiles[25].items.push({ type: ObjectType.StartingPoint });

        return {
                roomId: 'room-multi',
                mapId: 'map-multi',
                players: mockPlayers,
                currPlayer: mockPlayers[0],
                board,
                maxPlayers: mockPlayers.length,
                isLocked: false,
                boardSize: BoardSize.Medium,
                isDebug: false,
                gameMode: GameType.Classic,
                sanctuaryStates: {}

        };
};
