export interface WalletSnapshot {
    balance: number;
    ownedItemIds: string[];
}

// What one player earned at the end of a game.
export interface GameReward {
    roomId: string;
    amount: number;
    isWinner: boolean;
}

export interface WalletUpdatedPayload {
    balance: number;
    reward?: GameReward;
}
