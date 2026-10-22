import { WALLET_REWARDS, WalletRewards } from '@app/constants/wallet.consts';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { WalletRepository } from '@app/services/wallet/wallet.repository';
import { BOUTIQUE_ITEM_PRICES, EXCLUSIVE_GAME_AVATARS, WALLET_UPDATED_EVENT } from '@common/constants/boutique.const';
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
}

// Fails fast at startup rather than paying out amounts that break the reward rules.
export const validateWalletRewards = (rewards: WalletRewards): void => {
    const amounts = Object.values(rewards);
    if (amounts.some((amount) => !Number.isInteger(amount) || amount < 0)) {
        throw new Error('Wallet amounts must be non-negative integers');
    }
    if (rewards.startingBalance <= 0) {
        throw new Error('The starting balance must be strictly positive');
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

    /**
     * Pays every player still in the game: the victory prize to the winners (each member of the
     * winning team in CTF), the consolation prize to everyone else, including when nobody won. Each
     * player is told what they earned. Never throws: a payout failure must not block the end of the game.
     */
    async grantGameRewards({ roomId, gameMode, presentUserIds, winnerUserIds }: GameRewardsRequest): Promise<void> {
        const victoryPrize = gameMode === GameType.Ctf ? this.rewards.ctfTeamVictory : this.rewards.victory;
        const awards = [...new Set(presentUserIds)].map((userId) => {
            const isWinner = winnerUserIds.has(userId);
            return { userId, isWinner, amount: isWinner ? victoryPrize : this.rewards.consolation };
        });

        let balances: Map<string, number>;
        try {
            balances = await this.repository.awardCoins(awards, this.rewards.startingBalance);
        } catch (error) {
            this.logger.error(`Failed to pay the rewards of room ${roomId}`, error instanceof Error ? error.stack : String(error));
            return;
        }

        for (const { userId, isWinner, amount } of awards) {
            const balance = balances.get(userId);
            if (balance === undefined) continue;
            const payload: WalletUpdatedPayload = { balance, reward: { roomId, amount, isWinner } };
            this.presence.emitToUser(userId, WALLET_UPDATED_EVENT, payload);
        }
    }
}
