export interface WalletSnapshot {
    balance: number;
    ownedItemIds: string[];
}

// What one player earned at the end of a game.
export interface GameReward {
    roomId: string;
    amount: number;
    isWinner: boolean;
    // The part of [amount] taken from the entry fees of the game (0 or missing without an entry price).
    entryFeeShare?: number;
}

export interface WalletUpdatedPayload {
    balance: number;
    reward?: GameReward;
}
