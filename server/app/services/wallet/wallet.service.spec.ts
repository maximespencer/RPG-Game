import { WALLET_REWARDS } from '@app/constants/wallet.consts';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletRepository } from '@app/services/wallet/wallet.repository';
import { BOUTIQUE_ITEM_PRICES, WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameType } from '@common/enums/game-type.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { splitEntryFeePot, validateWalletRewards, WalletService } from './wallet.service';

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

describe('splitEntryFeePot', () => {
    // 2/3 of 100 is 66.67: the winner gets 67, the 33 left are shared by two.
    const ROUNDED_POT = 100;
    const ROUNDED_WINNER_SHARE = 67;
    const ROUNDED_LOSER_SHARE = 16;
    const EVEN_POT = 120;
    const EVEN_WINNER_SHARE = 40;
    const EVEN_LOSER_SHARE = 20;
    const POT = 90;

    it('gives 2/3 of the pot (rounded) to the winner and shares the rest between the others', () => {
        const shares = splitEntryFeePot(ROUNDED_POT, ['winner'], ['loser-1', 'loser-2']);

        expect(shares.get('winner')).toBe(ROUNDED_WINNER_SHARE);
        expect(shares.get('loser-1')).toBe(ROUNDED_LOSER_SHARE);
        expect(shares.get('loser-2')).toBe(ROUNDED_LOSER_SHARE);
    });

    it('gives the same amount to every winner', () => {
        const shares = splitEntryFeePot(EVEN_POT, ['winner-1', 'winner-2'], ['loser-1', 'loser-2']);

        expect(shares.get('winner-1')).toBe(EVEN_WINNER_SHARE);
        expect(shares.get('winner-2')).toBe(EVEN_WINNER_SHARE);
        expect(shares.get('loser-1')).toBe(EVEN_LOSER_SHARE);
        expect(shares.get('loser-2')).toBe(EVEN_LOSER_SHARE);
    });

    it('gives only the winners part to the last player left: the consolation is lost', () => {
        const winnersPart = 60;
        expect([...splitEntryFeePot(POT, ['winner'], [])]).toEqual([['winner', winnersPart]]);
    });

    it('gives nothing for a free game or a game nobody is left in', () => {
        expect(splitEntryFeePot(0, ['winner'], ['loser']).size).toBe(0);
        expect(splitEntryFeePot(POT, [], []).size).toBe(0);
    });
});

const WINNER_BALANCE = 150;
const ENTRY_FEE = 30;
const BALANCE_AFTER_FEE = 70;
const ABOVE_BALANCE = 500;
const REFUNDED_BALANCE = 100;
const OTHER_BALANCE = 110;

describe('WalletService', () => {
    const getWallet = jest.fn();
    const purchaseItem = jest.fn();
    const awardCoins = jest.fn();
    const spendCoins = jest.fn();
    const emitToUser = jest.fn();
    let service: WalletService;

    beforeEach(() => {
        jest.clearAllMocks();
        getWallet.mockResolvedValue({ balance: 40, ownedItemIds: ['game-avatar-nebula'] });
        service = new WalletService(
            { getWallet, purchaseItem, awardCoins, spendCoins } as unknown as WalletRepository,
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

    describe('debitEntryFee', () => {
        it('debits the fee and tells the account its new balance', async () => {
            spendCoins.mockResolvedValue({ kind: 'spent', balance: BALANCE_AFTER_FEE });

            await expect(service.debitEntryFee('user-1', ENTRY_FEE)).resolves.toBe('debited');
            expect(spendCoins).toHaveBeenCalledWith('user-1', ENTRY_FEE, WALLET_REWARDS.startingBalance);
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, { balance: BALANCE_AFTER_FEE });
        });

        it('never reaches the database for a free game', async () => {
            await expect(service.debitEntryFee('user-1', 0)).resolves.toBe('debited');
            expect(spendCoins).not.toHaveBeenCalled();
        });

        it('refuses an account that cannot pay', async () => {
            spendCoins.mockResolvedValue({ kind: WalletErrorCode.InsufficientFunds });

            await expect(service.debitEntryFee('user-1', ABOVE_BALANCE)).resolves.toBe(WalletErrorCode.InsufficientFunds);
            expect(emitToUser).not.toHaveBeenCalled();
        });

        it('reports a database failure instead of throwing', async () => {
            jest.spyOn(Logger.prototype, 'error').mockImplementation();
            spendCoins.mockRejectedValue(new Error('database unavailable'));

            await expect(service.debitEntryFee('user-1', ENTRY_FEE)).resolves.toBe('failed');
        });
    });

    describe('refundEntryFees', () => {
        it('credits back what was paid and tells each account', async () => {
            awardCoins.mockResolvedValue(new Map([['user-1', REFUNDED_BALANCE]]));

            await service.refundEntryFees([
                { userId: 'user-1', amount: ENTRY_FEE },
                { userId: 'user-2', amount: 0 },
            ]);

            expect(awardCoins).toHaveBeenCalledWith([{ userId: 'user-1', amount: ENTRY_FEE }], WALLET_REWARDS.startingBalance);
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, { balance: REFUNDED_BALANCE });
        });

        it('does nothing when nothing was paid', async () => {
            await service.refundEntryFees([{ userId: 'user-1', amount: 0 }]);
            expect(awardCoins).not.toHaveBeenCalled();
        });
    });

    describe('grantGameRewards', () => {
        it('adds the share of the entry fees to the usual prizes', async () => {
            const pot = 60;
            const winnerShare = 40;
            const loserShare = 20;
            awardCoins.mockResolvedValue(new Map([['user-1', WINNER_BALANCE]]));

            await service.grantGameRewards({
                roomId: 'room-1',
                gameMode: GameType.Classic,
                presentUserIds: ['user-1', 'user-2'],
                winnerUserIds: new Set(['user-1']),
                entryFeePot: pot,
            });

            expect(awardCoins).toHaveBeenCalledWith(
                [
                    { userId: 'user-1', isWinner: true, entryFeeShare: winnerShare, amount: WALLET_REWARDS.victory + winnerShare },
                    { userId: 'user-2', isWinner: false, entryFeeShare: loserShare, amount: WALLET_REWARDS.consolation + loserShare },
                ],
                WALLET_REWARDS.startingBalance,
            );
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, {
                balance: WINNER_BALANCE,
                reward: { roomId: 'room-1', amount: WALLET_REWARDS.victory + winnerShare, isWinner: true, entryFeeShare: winnerShare },
            });
        });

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
                    { userId: 'user-1', isWinner: true, entryFeeShare: 0, amount: WALLET_REWARDS.victory },
                    { userId: 'user-2', isWinner: false, entryFeeShare: 0, amount: WALLET_REWARDS.consolation },
                ],
                WALLET_REWARDS.startingBalance,
            );
            expect(emitToUser).toHaveBeenCalledWith('user-1', WALLET_UPDATED_EVENT, {
                balance: WINNER_BALANCE,
                reward: { roomId: 'room-1', amount: WALLET_REWARDS.victory, isWinner: true, entryFeeShare: 0 },
            });
            expect(emitToUser).toHaveBeenCalledWith('user-2', WALLET_UPDATED_EVENT, {
                balance: OTHER_BALANCE,
                reward: { roomId: 'room-1', amount: WALLET_REWARDS.consolation, isWinner: false, entryFeeShare: 0 },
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
                    { userId: 'user-1', isWinner: true, entryFeeShare: 0, amount: WALLET_REWARDS.ctfTeamVictory },
                    { userId: 'user-2', isWinner: true, entryFeeShare: 0, amount: WALLET_REWARDS.ctfTeamVictory },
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
