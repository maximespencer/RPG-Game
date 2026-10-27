import { WALLET_REWARDS } from '@app/constants/wallet.consts';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletRepository } from '@app/services/wallet/wallet.repository';
import { BOUTIQUE_ITEM_PRICES, WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameType } from '@common/enums/game-type.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { validateWalletRewards, WalletService } from './wallet.service';

describe('validateWalletRewards', () => {
    it('accepts the configured amounts', () => {
        expect(() => validateWalletRewards(WALLET_REWARDS)).not.toThrow();
    });

    it('rejects a starting balance that is not strictly positive', () => {
        expect(() => validateWalletRewards({ ...WALLET_REWARDS, startingBalance: 0 })).toThrow();
    });

    it('rejects a consolation prize that is not strictly lower than the victory prizes', () => {
        expect(() => validateWalletRewards({ ...WALLET_REWARDS, consolation: WALLET_REWARDS.victory })).toThrow();
        expect(() => validateWalletRewards({ ...WALLET_REWARDS, consolation: WALLET_REWARDS.ctfTeamVictory })).toThrow();
    });

    it('rejects amounts that are negative or not integers', () => {
        expect(() => validateWalletRewards({ ...WALLET_REWARDS, consolation: -1 })).toThrow();
        expect(() => validateWalletRewards({ ...WALLET_REWARDS, victory: 1.5 })).toThrow();
    });
});

const WINNER_BALANCE = 150;
const OTHER_BALANCE = 110;

describe('WalletService', () => {
    const getWallet = jest.fn();
    const purchaseItem = jest.fn();
    const awardCoins = jest.fn();
    const emitToUser = jest.fn();
    let service: WalletService;

    beforeEach(() => {
        jest.clearAllMocks();
        getWallet.mockResolvedValue({ balance: 40, ownedItemIds: ['game-avatar-nebula'] });
        service = new WalletService(
            { getWallet, purchaseItem, awardCoins } as unknown as WalletRepository,
            { emitToUser } as unknown as SessionPresenceService,
        );
    });

    it('reads the wallet with the configured starting balance', async () => {
        await expect(service.getWallet('user-1')).resolves.toEqual({ balance: 40, ownedItemIds: ['game-avatar-nebula'] });
        expect(getWallet).toHaveBeenCalledWith('user-1', WALLET_REWARDS.startingBalance);
    });

    describe('purchase', () => {
        it('charges the server price, returns the new wallet and tells the account', async () => {
            purchaseItem.mockResolvedValue({ kind: 'purchased', balance: 40 });

            await expect(service.purchase('user-1', 'game-avatar-nebula')).resolves.toEqual({ balance: 40, ownedItemIds: ['game-avatar-nebula'] });

            expect(purchaseItem).toHaveBeenCalledWith(
                'user-1',
                'game-avatar-nebula',
                BOUTIQUE_ITEM_PRICES['game-avatar-nebula'],
                WALLET_REWARDS.startingBalance,
            );
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, { balance: 40 });
        });

        it('refuses an item that is not sold', async () => {
            await expect(service.purchase('user-1', 'toString')).rejects.toThrow(NotFoundException);
            expect(purchaseItem).not.toHaveBeenCalled();
        });

        it.each([WalletErrorCode.InsufficientFunds, WalletErrorCode.ItemAlreadyOwned])('reports %s as a conflict', async (code) => {
            purchaseItem.mockResolvedValue({ kind: code });

            const error = await service.purchase('user-1', 'name-color-gold').catch((caught) => caught);

            expect(error).toBeInstanceOf(ConflictException);
            expect(error.getResponse()).toEqual(expect.objectContaining({ code }));
            expect(emitToUser).not.toHaveBeenCalled();
        });
    });

    describe('ownsAvatar', () => {
        it('lets anyone use an avatar that is not sold', async () => {
            await expect(service.ownsAvatar('user-1', AvatarEnum.Avatar1)).resolves.toBe(true);
            expect(getWallet).not.toHaveBeenCalled();
        });

        it('lets only the buyers use an exclusive avatar', async () => {
            await expect(service.ownsAvatar('user-1', AvatarEnum.Avatar13)).resolves.toBe(true);
            await expect(service.ownsAvatar('user-1', AvatarEnum.Avatar14)).resolves.toBe(false);
        });
    });

    describe('grantGameRewards', () => {
        it('pays the victory prize to the winner and the consolation prize to the others', async () => {
            awardCoins.mockResolvedValue(
                new Map([
                    ['user-1', WINNER_BALANCE],
                    ['user-2', OTHER_BALANCE],
                ]),
            );

            await service.grantGameRewards({
                roomId: 'room-1',
                gameMode: GameType.Classic,
                presentUserIds: ['user-1', 'user-2'],
                winnerUserIds: new Set(['user-1']),
            });

            expect(awardCoins).toHaveBeenCalledWith(
                [
                    { userId: 'user-1', isWinner: true, amount: WALLET_REWARDS.victory },
                    { userId: 'user-2', isWinner: false, amount: WALLET_REWARDS.consolation },
                ],
                WALLET_REWARDS.startingBalance,
            );
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, {
                balance: WINNER_BALANCE,
                reward: { roomId: 'room-1', amount: WALLET_REWARDS.victory, isWinner: true },
            });
            expect(emitToUser).toHaveBeenCalledWith('user-2', WALLET_UPDATED_EVENT, {
                balance: OTHER_BALANCE,
                reward: { roomId: 'room-1', amount: WALLET_REWARDS.consolation, isWinner: false },
            });
        });

        it('pays the CTF prize to each member of the winning team', async () => {
            awardCoins.mockResolvedValue(new Map());

            await service.grantGameRewards({
                roomId: 'room-1',
                gameMode: GameType.Ctf,
                presentUserIds: ['user-1', 'user-2'],
                winnerUserIds: new Set(['user-1', 'user-2']),
            });

            expect(awardCoins).toHaveBeenCalledWith(
                [
                    { userId: 'user-1', isWinner: true, amount: WALLET_REWARDS.ctfTeamVictory },
                    { userId: 'user-2', isWinner: true, amount: WALLET_REWARDS.ctfTeamVictory },
                ],
                WALLET_REWARDS.startingBalance,
            );
        });

        it('pays the consolation prize to everyone when nobody won', async () => {
            awardCoins.mockResolvedValue(new Map());

            await service.grantGameRewards({
                roomId: 'room-1',
                gameMode: GameType.Classic,
                presentUserIds: ['user-1', 'user-2'],
                winnerUserIds: new Set(),
            });

            const amounts = awardCoins.mock.calls[0][0].map((award: { amount: number }) => award.amount);
            expect(amounts).toEqual([WALLET_REWARDS.consolation, WALLET_REWARDS.consolation]);
        });

        it('tells no one about a deleted account it skipped', async () => {
            awardCoins.mockResolvedValue(new Map([['user-1', WINNER_BALANCE]]));

            await service.grantGameRewards({
                roomId: 'room-1',
                gameMode: GameType.Classic,
                presentUserIds: ['user-1', 'gone'],
                winnerUserIds: new Set(['user-1']),
            });

            expect(emitToUser).toHaveBeenCalledTimes(1);
        });

        it('never throws when the payout fails', async () => {
            jest.spyOn(Logger.prototype, 'error').mockImplementation();
            awardCoins.mockRejectedValue(new Error('database unavailable'));

            await expect(
                service.grantGameRewards({ roomId: 'room-1', gameMode: GameType.Classic, presentUserIds: ['user-1'], winnerUserIds: new Set() }),
            ).resolves.toBeUndefined();
            expect(emitToUser).not.toHaveBeenCalled();
        });
    });
});
