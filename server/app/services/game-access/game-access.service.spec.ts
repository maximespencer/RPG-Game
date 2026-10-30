import { FriendshipsService } from '@app/services/friendships/friendships.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { GameAccess } from '@common/enums/game-access.enum';
import { Game } from '@common/interfaces/game.interface';
import { GameAccessService } from './game-access.service';

describe('GameAccessService', () => {
    const rooms = { listedGames: jest.fn(), mapImageOf: jest.fn(), isFull: jest.fn() } as unknown as jest.Mocked<RoomsService>;
    const friendships = { areFriends: jest.fn() } as unknown as jest.Mocked<FriendshipsService>;
    const service = new GameAccessService(rooms, friendships);

    beforeEach(() => jest.clearAllMocks());

    it('allows public games without querying friendships', async () => {
        const game = { access: GameAccess.Public, organizerUserId: 'owner' } as Game;

        await expect(service.canAccess(game, 'viewer')).resolves.toBe(true);
        expect(friendships.areFriends).not.toHaveBeenCalled();
    });

    it('always allows the organizer into their friends-only game', async () => {
        const game = { access: GameAccess.FriendsOnly, organizerUserId: 'owner' } as Game;

        await expect(service.canAccess(game, 'owner')).resolves.toBe(true);
        expect(friendships.areFriends).not.toHaveBeenCalled();
    });

    it('uses the authoritative friendship lookup for other users', async () => {
        const game = { access: GameAccess.FriendsOnly, organizerUserId: 'owner' } as Game;
        friendships.areFriends.mockResolvedValue(false);

        await expect(service.canAccess(game, 'viewer')).resolves.toBe(false);
        expect(friendships.areFriends).toHaveBeenCalledWith('owner', 'viewer');
    });

    it('returns a personalized list of joinable games', async () => {
        const publicGame = { roomId: 'public', access: GameAccess.Public, organizerUserId: 'owner' } as Game;
        const privateGame = { roomId: 'friends', access: GameAccess.FriendsOnly, organizerUserId: 'owner' } as Game;
        rooms.listedGames.mockReturnValue([publicGame, privateGame]);
        friendships.areFriends.mockResolvedValue(false);
        rooms.mapImageOf.mockReturnValue(null);
        rooms.isFull.mockReturnValue(false);

        await expect(service.getVisibleJoinableGames('viewer')).resolves.toEqual([{ ...publicGame, mapImage: null, isFull: false }]);
    });

    it('sends each listed game with its map preview (3.5.1.3)', async () => {
        const game = { roomId: 'room', access: GameAccess.Public, organizerUserId: 'owner' } as Game;
        rooms.listedGames.mockReturnValue([game]);
        rooms.mapImageOf.mockReturnValue('data:image/jpeg;base64,AAAA');
        rooms.isFull.mockReturnValue(false);

        await expect(service.getVisibleJoinableGames('viewer')).resolves.toEqual([
            { ...game, mapImage: 'data:image/jpeg;base64,AAAA', isFull: false },
        ]);
        expect(rooms.mapImageOf).toHaveBeenCalledWith('room');
        // The game itself is left as is: every in-game event carries it.
        expect(game).not.toHaveProperty('mapImage');
    });

    it('marks each listed game open or full (3.5.1.5)', async () => {
        const open = { roomId: 'open', access: GameAccess.Public, organizerUserId: 'owner' } as Game;
        const full = { roomId: 'full', access: GameAccess.Public, organizerUserId: 'owner' } as Game;
        rooms.listedGames.mockReturnValue([open, full]);
        rooms.mapImageOf.mockReturnValue(null);
        rooms.isFull.mockImplementation((game) => game === full);

        const listed = await service.getVisibleJoinableGames('viewer');

        expect(listed.map((game) => [game.roomId, game.isFull])).toEqual([['open', false], ['full', true]]);
    });
});
