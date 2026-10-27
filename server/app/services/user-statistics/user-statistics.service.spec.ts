import { UserStatisticsRepository } from '@app/services/user-statistics/user-statistics.repository';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { GameType } from '@common/enums/game-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { mapGameTypeToStatisticsMode, UserStatisticsService } from './user-statistics.service';

const EIGHT_SECONDS = 8;
const FIVE_SECONDS = 5;
const SIX_SECONDS = 6;

const player = (playerId: string, isVirtual = false): Player => ({ playerId, isVirtual }) as Player;
const game = (players: Player[], gameMode = GameType.Classic, roomId = 'room-1'): Game => ({ roomId, players, gameMode }) as Game;

describe('mapGameTypeToStatisticsMode', () => {
    it('maps every shared game type to a stable database value', () => {
        expect(mapGameTypeToStatisticsMode(GameType.Classic)).toBe('classic');
        expect(mapGameTypeToStatisticsMode(GameType.Ctf)).toBe('ctf');
    });
});

describe('UserStatisticsService', () => {
    const recordCompletedGame = jest.fn();
    const getStatistics = jest.fn();
    const repository = { recordCompletedGame, getStatistics } as unknown as UserStatisticsRepository;
    const grantGameRewards = jest.fn();
    const walletService = { grantGameRewards } as unknown as WalletService;
    const getPot = jest.fn();
    const clearEntryFees = jest.fn();
    const entryFeeService = { getPot, clear: clearEntryFees } as unknown as EntryFeeService;
    let service: UserStatisticsService;

    beforeEach(() => {
        jest.clearAllMocks();
        recordCompletedGame.mockResolvedValue(undefined);
        grantGameRewards.mockResolvedValue(undefined);
        getPot.mockReturnValue(0);
        service = new UserStatisticsService(repository, walletService, entryFeeService);
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('rejects a second participant for the same account in one room', () => {
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');

        expect(() => service.registerParticipant('room-1', 'user-1', 'player-2', 'socket-2')).toThrow(ConflictException);
    });

    it('rejects a duplicate match player id', () => {
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');

        expect(() => service.registerParticipant('room-1', 'user-2', 'player-1', 'socket-2')).toThrow(ConflictException);
    });

    it('removes a waiting participant so the account can rejoin', () => {
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');

        service.removeWaitingParticipant('room-1', 'player-1');

        expect(service.hasParticipant('room-1', 'user-1')).toBe(false);
        expect(() => service.registerParticipant('room-1', 'user-1', 'player-new', 'socket-new')).not.toThrow();
    });

    it('does not remove a participant after the start snapshot is frozen', () => {
        const startedGame = game([player('player-1')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.startGame(startedGame);

        service.removeWaitingParticipant('room-1', 'player-1');

        expect(service.hasParticipant('room-1', 'user-1')).toBe(true);
    });

    it('freezes registered human participants when gameplay starts and excludes bots', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const startedGame = game([player('player-1'), player('bot-1', true)]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'should-not-be-a-bot', 'bot-1', 'bot-socket');
        service.startGame(startedGame);
        service.registerParticipant('room-1', 'late-user', 'late-player', 'late-socket');

        await service.completeGame(startedGame, ['player-1'], new Date('2026-01-01T00:00:08.999Z'));

        expect(recordCompletedGame).toHaveBeenCalledWith('classic', EIGHT_SECONDS, ['user-1'], ['user-1']);
    });

    it('keeps an abandoned participant in games played but removes their win', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const startedGame = game([player('player-1'), player('player-2')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
        service.startGame(startedGame);
        service.markParticipantAbandoned('room-1', 'user-2');

        await service.completeGame(startedGame, ['player-2'], new Date('2026-01-01T00:00:05.000Z'));

        expect(recordCompletedGame).toHaveBeenCalledWith('classic', FIVE_SECONDS, ['user-1', 'user-2'], []);
    });

    it('resolves every human winner supplied for a CTF team', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const startedGame = game([player('player-1'), player('player-2'), player('bot-1', true)], GameType.Ctf);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
        service.startGame(startedGame);

        await service.completeGame(startedGame, ['player-1', 'bot-1'], new Date('2026-01-01T00:00:06.000Z'));

        expect(recordCompletedGame).toHaveBeenCalledWith('ctf', SIX_SECONDS, ['user-1', 'user-2'], ['user-1']);
    });

    it('pays the players still in the game, winners apart, before the game is saved', async () => {
        const startedGame = game([player('player-1'), player('player-2'), player('player-3'), player('bot-1', true)], GameType.Ctf);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
        service.registerParticipant('room-1', 'user-3', 'player-3', 'socket-3');
        service.startGame(startedGame);
        service.markParticipantAbandoned('room-1', 'user-3');
        grantGameRewards.mockImplementation(async () => expect(recordCompletedGame).not.toHaveBeenCalled());

        await service.completeGame(startedGame, ['player-1', 'player-3', 'bot-1']);

        expect(grantGameRewards).toHaveBeenCalledWith({
            roomId: 'room-1',
            gameMode: GameType.Ctf,
            presentUserIds: ['user-1', 'user-2'],
            winnerUserIds: new Set(['user-1']),
            entryFeePot: 0,
        });
    });

    it('shares the entry fees paid for the game and then forgets them', async () => {
        const startedGame = game([player('player-1'), player('player-2')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
        service.startGame(startedGame);
        const pot = 60;
        getPot.mockReturnValue(pot);

        await service.completeGame(startedGame, ['player-1']);

        expect(getPot).toHaveBeenCalledWith('room-1');
        expect(grantGameRewards).toHaveBeenCalledWith(expect.objectContaining({ entryFeePot: pot }));
        expect(clearEntryFees).toHaveBeenCalledWith('room-1');
    });

    it('pays every player still in a game that ends without a winner', async () => {
        const startedGame = game([player('player-1'), player('player-2')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
        service.startGame(startedGame);

        await service.completeGame(startedGame, []);

        expect(grantGameRewards).toHaveBeenCalledWith(
            expect.objectContaining({ presentUserIds: ['user-1', 'user-2'], winnerUserIds: new Set() }),
        );
    });

    it('coalesces concurrent completion calls for a room', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        let resolvePersistence: () => void;
        recordCompletedGame.mockReturnValue(new Promise<void>((resolve) => (resolvePersistence = resolve)));
        const startedGame = game([player('player-1')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.startGame(startedGame);

        const first = service.completeGame(startedGame, ['player-1'], new Date('2026-01-01T00:00:02.000Z'));
        const second = service.completeGame(startedGame, [], new Date('2026-01-01T00:00:03.000Z'));

        expect(second).toBe(first);
        // Lets the first completion get past paying the rewards.
        await Promise.resolve();
        await Promise.resolve();
        expect(recordCompletedGame).toHaveBeenCalledTimes(1);
        expect(grantGameRewards).toHaveBeenCalledTimes(1);
        resolvePersistence();
        await first;
    });

    it('retains tracking after a persistence failure so an explicit retry is possible', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        jest.spyOn(Logger.prototype, 'error').mockImplementation();
        recordCompletedGame.mockRejectedValueOnce(new Error('database unavailable')).mockResolvedValueOnce(undefined);
        const startedGame = game([player('player-1')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.startGame(startedGame);

        await expect(service.completeGame(startedGame, ['player-1'], new Date('2026-01-01T00:00:02.000Z'))).rejects.toThrow(
            'database unavailable',
        );
        await expect(service.completeGame(startedGame, ['player-1'], new Date('2026-01-01T00:00:02.000Z'))).resolves.toBeUndefined();

        expect(recordCompletedGame).toHaveBeenCalledTimes(2);
        expect(grantGameRewards).toHaveBeenCalledTimes(1);
    });

    it('cleans tracking after success', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
        const startedGame = game([player('player-1')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.startGame(startedGame);
        await service.completeGame(startedGame, [], new Date('2026-01-01T00:00:01.000Z'));

        await expect(service.completeGame(startedGame, [], new Date('2026-01-01T00:00:02.000Z'))).rejects.toThrow(BadRequestException);
        expect(() => service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-new')).not.toThrow();
    });

    it('cancels a game without writing statistics', async () => {
        const startedGame = game([player('player-1')]);
        service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
        service.startGame(startedGame);

        service.cancelGame('room-1');

        await expect(service.completeGame(startedGame, [], new Date())).rejects.toThrow(BadRequestException);
        expect(recordCompletedGame).not.toHaveBeenCalled();
    });

    describe('abortGame', () => {
        const twoPlayerGame = () => {
            const startedGame = game([player('player-1'), player('player-2')]);
            service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
            service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
            service.startGame(startedGame);
            return startedGame;
        };

        it('records a loss for those who left a game cut short and a win for the last player in it', async () => {
            const startedGame = twoPlayerGame();
            service.markParticipantAbandoned('room-1', 'user-2');

            await service.abortGame(startedGame, ['player-1'], new Date());

            expect(recordCompletedGame).toHaveBeenCalledWith('classic', 0, ['user-1', 'user-2'], ['user-1']);
            await expect(service.completeGame(startedGame, [], new Date())).rejects.toThrow(BadRequestException);
        });

        it('pays the last player as the winner and nothing to those who left', async () => {
            const startedGame = twoPlayerGame();
            service.markParticipantAbandoned('room-1', 'user-2');

            await service.abortGame(startedGame, ['player-1'], new Date());

            expect(grantGameRewards).toHaveBeenCalledWith(
                expect.objectContaining({ presentUserIds: ['user-1'], winnerUserIds: new Set(['user-1']) }),
            );
        });

        it('records only the leavers as losses when no human is left to win', async () => {
            const startedGame = twoPlayerGame();
            service.markParticipantAbandoned('room-1', 'user-1');
            service.markParticipantAbandoned('room-1', 'user-2');

            await service.abortGame(startedGame, [], new Date());

            expect(recordCompletedGame).toHaveBeenCalledWith('classic', 0, ['user-1', 'user-2'], []);
        });

        it('records nothing when nobody left', async () => {
            const startedGame = twoPlayerGame();

            await service.abortGame(startedGame, [], new Date());

            expect(recordCompletedGame).not.toHaveBeenCalled();
            await expect(service.completeGame(startedGame, [], new Date())).rejects.toThrow(BadRequestException);
        });

        it('does not count a player who came back as having left', async () => {
            const startedGame = twoPlayerGame();
            service.markParticipantAbandoned('room-1', 'user-2');
            service.joinStartedGame('room-1', 'user-2', 'player-2', 'socket-back');

            await service.abortGame(startedGame, [], new Date());

            expect(recordCompletedGame).not.toHaveBeenCalled();
        });

        it('clears tracking without throwing when saving fails', async () => {
            jest.spyOn(Logger.prototype, 'error').mockImplementation();
            recordCompletedGame.mockRejectedValueOnce(new Error('database unavailable'));
            const startedGame = twoPlayerGame();
            service.markParticipantAbandoned('room-1', 'user-2');

            await expect(service.abortGame(startedGame, [], new Date())).resolves.toBeUndefined();
            await expect(service.completeGame(startedGame, [], new Date())).rejects.toThrow(BadRequestException);
        });
    });

    it('delegates reads to the repository', async () => {
        const statistics = [{ mode: 'classic', gamesPlayed: 1, gamesWon: 1, averageGameLengthSeconds: 10 }];
        getStatistics.mockResolvedValue(statistics);

        await expect(service.getStatistics('user-1')).resolves.toBe(statistics);
        expect(getStatistics).toHaveBeenCalledWith('user-1');
    });

    describe('joinStartedGame', () => {
        it('saves a player who dropped in after the start like any other player, and lets them win', async () => {
            const startedGame = game([player('player-1')]);
            service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
            service.startGame(startedGame);

            service.joinStartedGame('room-1', 'user-3', 'player-3', 'socket-3');
            expect(service.hasParticipant('room-1', 'user-3')).toBe(true);
            await service.completeGame(startedGame, ['player-3'], new Date());

            expect(recordCompletedGame).toHaveBeenCalledWith('classic', 0, ['user-1', 'user-3'], ['user-3']);
        });

        it('keeps a player who dropped in then out in games played, like a regular player who left', async () => {
            const startedGame = game([player('player-1')]);
            service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
            service.startGame(startedGame);
            service.joinStartedGame('room-1', 'user-3', 'player-3', 'socket-3');

            service.markParticipantAbandoned('room-1', 'user-3');
            await service.completeGame(startedGame, ['player-1'], new Date());

            expect(recordCompletedGame).toHaveBeenCalledWith('classic', 0, ['user-1', 'user-3'], ['user-1']);
        });

        it('no longer counts a player coming back after a drop-out as having abandoned', async () => {
            const startedGame = game([player('player-1'), player('player-2')]);
            service.registerParticipant('room-1', 'user-1', 'player-1', 'socket-1');
            service.registerParticipant('room-1', 'user-2', 'player-2', 'socket-2');
            service.startGame(startedGame);
            service.markParticipantAbandoned('room-1', 'user-2');

            service.joinStartedGame('room-1', 'user-2', 'player-2', 'socket-back');
            await service.completeGame(startedGame, ['player-2'], new Date());

            expect(recordCompletedGame).toHaveBeenCalledWith('classic', 0, ['user-1', 'user-2'], ['user-2']);
        });

        it('ignores a game that has not started', () => {
            service.joinStartedGame('room-1', 'user-3', 'player-3', 'socket-3');
            expect(service.hasParticipant('room-1', 'user-3')).toBe(false);
        });
    });
});
