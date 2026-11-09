import { ENTRY_FEE_POT, WALLET_REWARDS, WalletRewards } from '@app/constants/wallet.consts';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletRepository } from '@app/services/wallet/wallet.repository';
import { BOUTIQUE_ITEM_PRICES, EXCLUSIVE_GAME_AVATARS, WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
import { MAX_WALLET_BALANCE } from '@common/constants/wallet.consts';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameType } from '@common/enums/game-type.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { WalletSnapshot, WalletUpdatedPayload } from '@common/interfaces/wallet/wallet.interface';
import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';

export interface GameRewardsRequest {
    roomId: string;
    gameMode: GameType;
    // The accounts still in the game when it ended: anyone who left it earns nothing.
    presentUserIds: string[];
    winnerUserIds: ReadonlySet<string>;
    // Every entry fee paid for this game (0 when it has no entry price).
    entryFeePot?: number;
}

/**
 * Shares the entry fees of a game: 2/3 of the pot (rounded) to the winners and the rest to the other
 * players still in it, in equal parts within each group. A group with nobody in it loses its part: the
 * last player left after the others abandoned gets only the winners' 2/3 (the consolation is "lost").
 * Leftovers of the integer division are not handed out.
 */
export const splitEntryFeePot = (pot: number, winnerUserIds: string[], loserUserIds: string[]): Map<string, number> => {
    const shares = new Map<string, number>();
    if (pot <= 0) return shares;

    const winnersPot = Math.round((pot * ENTRY_FEE_POT.winnersParts) / ENTRY_FEE_POT.totalParts);
    const losersPot = pot - winnersPot;
    for (const userId of winnerUserIds) shares.set(userId, Math.floor(winnersPot / winnerUserIds.length));
    for (const userId of loserUserIds) shares.set(userId, Math.floor(losersPot / loserUserIds.length));
    return shares;
};

// Fails fast at startup rather than paying out amounts that break the reward rules.
export const validateWalletRewards = (rewards: WalletRewards): void => {
    const amounts = Object.values(rewards);
    if (amounts.some((amount) => !Number.isInteger(amount) || amount < 0)) {
        throw new Error('Wallet amounts must be non-negative integers');
    }
    if (rewards.startingBalance <= 0) {
        throw new Error('The starting balance must be strictly positive');
    }
    if (rewards.startingBalance > MAX_WALLET_BALANCE) {
        throw new Error('The starting balance cannot exceed the maximum balance');
    }
    if (rewards.consolation >= rewards.victory || rewards.consolation >= rewards.ctfTeamVictory) {
        throw new Error('The consolation prize must be strictly lower than the victory prize');
    }
};

const MESSAGES: Record<WalletErrorCode, string> = {
    [WalletErrorCode.InsufficientFunds]: 'Solde insuffisant pour acheter cet élément',
    [WalletErrorCode.ItemAlreadyOwned]: 'Vous possédez déjà cet élément',
    [WalletErrorCode.UnknownItem]: 'Élément introuvable dans la boutique',
};

export type EntryFeeDebit = 'debited' | WalletErrorCode.InsufficientFunds | 'failed';

@Injectable()
export class WalletService {
    private readonly logger = new Logger(WalletService.name);
    private readonly rewards: WalletRewards = WALLET_REWARDS;

    constructor(
        private readonly repository: WalletRepository,
        private readonly presence: SessionPresenceService,
    ) {
        validateWalletRewards(this.rewards);
    }

    static exclusiveItemFor(avatar: AvatarEnum | undefined): string | undefined {
        return Object.entries(EXCLUSIVE_GAME_AVATARS).find(([, exclusiveAvatar]) => exclusiveAvatar === avatar)?.[0];
    }

    getWallet(userId: string): Promise<WalletSnapshot> {
        return this.repository.getWallet(userId, this.rewards.startingBalance);
    }

    async purchase(userId: string, itemId: string): Promise<WalletSnapshot> {
        const price = Object.hasOwn(BOUTIQUE_ITEM_PRICES, itemId) ? BOUTIQUE_ITEM_PRICES[itemId] : undefined;
        if (price === undefined) {
            throw new NotFoundException({ statusCode: 404, code: WalletErrorCode.UnknownItem, message: MESSAGES[WalletErrorCode.UnknownItem] });
        }

        const result = await this.repository.purchaseItem(userId, itemId, price, this.rewards.startingBalance);
        if (result.kind !== 'purchased') {
            throw new ConflictException({ statusCode: 409, code: result.kind, message: MESSAGES[result.kind] });
        }

        const wallet = await this.getWallet(userId);
        this.presence.emitToUser(userId, WALLET_UPDATED_EVENT, { balance: wallet.balance } satisfies WalletUpdatedPayload);
        return wallet;
    }

    // Any avatar that is not sold in the boutique is free for everyone.
    async ownsAvatar(userId: string, avatar: AvatarEnum | undefined): Promise<boolean> {
        const itemId = WalletService.exclusiveItemFor(avatar);
        if (!itemId) return true;

        const { ownedItemIds } = await this.getWallet(userId);
        return ownedItemIds.includes(itemId);
    }

    // A free entry (0) never reaches the database.
    async debitEntryFee(userId: string, amount: number): Promise<EntryFeeDebit> {
        if (amount <= 0) return 'debited';
        try {
            const result = await this.repository.spendCoins(userId, amount, this.rewards.startingBalance);
            if (result.kind !== 'spent') return result.kind;
            this.presence.emitToUser(userId, WALLET_UPDATED_EVENT, { balance: result.balance } satisfies WalletUpdatedPayload);
            return 'debited';
        } catch (error) {
            this.logger.error(`Failed to debit an entry fee of ${amount}`, error instanceof Error ? error.stack : String(error));
            return 'failed';
        }
    }

    // Never throws: the player leaves the room either way.
    async refundEntryFees(refunds: { userId: string; amount: number }[]): Promise<void> {
        const owed = refunds.filter(({ amount }) => amount > 0);
        if (owed.length === 0) return;

        let balances: Map<string, number>;
        try {
            balances = await this.repository.awardCoins(owed, this.rewards.startingBalance);
        } catch (error) {
            this.logger.error('Failed to refund entry fees', error instanceof Error ? error.stack : String(error));
            return;
        }

        for (const [userId, balance] of balances) {
            this.presence.emitToUser(userId, WALLET_UPDATED_EVENT, { balance } satisfies WalletUpdatedPayload);
        }
    }

    /**
     * Pays every player still in the game: the victory prize to the winners (each member of the
     * winning team in CTF), the consolation prize to everyone else, including when nobody won, plus
     * their share of the entry fees (splitEntryFeePot). Each player is told what they earned. Never
     * throws: a payout failure must not block the end of the game.
     */
    async grantGameRewards({ roomId, gameMode, presentUserIds, winnerUserIds, entryFeePot = 0 }: GameRewardsRequest): Promise<void> {
        const victoryPrize = gameMode === GameType.Ctf ? this.rewards.ctfTeamVictory : this.rewards.victory;
        const players = [...new Set(presentUserIds)];
        const winners = players.filter((userId) => winnerUserIds.has(userId));
        const losers = players.filter((userId) => !winnerUserIds.has(userId));
        const potShares = splitEntryFeePot(entryFeePot, winners, losers);
        const awards = players.map((userId) => {
            const isWinner = winnerUserIds.has(userId);
            const entryFeeShare = potShares.get(userId) ?? 0;
            return { userId, isWinner, entryFeeShare, amount: (isWinner ? victoryPrize : this.rewards.consolation) + entryFeeShare };
        });

        let balances: Map<string, number>;
        try {
            balances = await this.repository.awardCoins(awards, this.rewards.startingBalance);
        } catch (error) {
            this.logger.error(`Failed to pay the rewards of room ${roomId}`, error instanceof Error ? error.stack : String(error));
            return;
        }

        for (const { userId, isWinner, amount, entryFeeShare } of awards) {
            const balance = balances.get(userId);
            if (balance === undefined) continue;
            const payload: WalletUpdatedPayload = { balance, reward: { roomId, amount, isWinner, entryFeeShare } };
            this.presence.emitToUser(userId, WALLET_UPDATED_EVENT, payload);
        }
    }
}
