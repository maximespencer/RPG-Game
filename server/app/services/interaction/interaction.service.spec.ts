import { RoomsService } from '@app/services/rooms/rooms.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { InteractionService } from './interaction.service';

describe('InteractionService', () => {
    const player = {
        socketId: 'socket-1', playerId: 'p1', isActive: true, isFrozen: false,
        position: { x: 0, y: 0 }, character: {},
    } as Player;
    const game = {
        roomId: 'room', currPlayer: player, players: [player], actionsRemaining: 1,
        board: { tiles: [
            { type: TileType.Moon, position: { x: 0, y: 0 }, items: [], player },
            { type: TileType.ClosedDoor, position: { x: 1, y: 0 }, items: [] },
        ] },
        boardSize: BoardSize.Small, gameMode: GameType.Classic,
    } as Game;
    const rooms = { findGameByRoomId: jest.fn(() => game) } as unknown as RoomsService;
    const service = new InteractionService(rooms);

    beforeEach(() => {
        game.actionsRemaining = 1;
        player.isFrozen = false;
    });

    it('resolves only the current player and a neighboring server tile', () => {
        expect(service.resolve('socket-1', { roomId: 'room', targetPosition: { x: 1, y: 0 } })?.target.type)
            .toBe(TileType.ClosedDoor);
        expect(service.resolve('other', { roomId: 'room', targetPosition: { x: 1, y: 0 } })).toBeNull();
        expect(service.resolve('socket-1', { roomId: 'room', targetPosition: { x: 9, y: 9 } })).toBeNull();
    });

    it('rejects a frozen player or a player without actions', () => {
        player.isFrozen = true;
        expect(service.resolve('socket-1', { roomId: 'room', targetPosition: { x: 1, y: 0 } })).toBeNull();
        player.isFrozen = false;
        game.actionsRemaining = 0;
        expect(service.resolve('socket-1', { roomId: 'room', targetPosition: { x: 1, y: 0 } })).toBeNull();
    });

    it('consumes the authoritative action once', () => {
        const context = service.resolve('socket-1', { roomId: 'room', targetPosition: { x: 1, y: 0 } });
        expect(context).not.toBeNull();
        if (!context) throw new Error('Expected an interaction context');
        service.consume(context.game);
        expect(game.actionsRemaining).toBe(0);
    });
});
