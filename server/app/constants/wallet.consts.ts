// Every amount of virtual currency the server hands out. WalletService checks these rules at startup:
// - startingBalance > 0
// - consolation < victory and consolation < ctfTeamVictory
// Virtual players have no account and never receive anything.
export const WALLET_REWARDS = {
    // Given once, to a new account (on its first wallet read).
    startingBalance: 100,
    // To the winner of a classic game.
    victory: 50,
    // To each member of the winning team of a CTF game.
    ctfTeamVictory: 50,
    // To every other human still in the game when it ends, including when it ends without a winner.
    consolation: 10,
} as const;

export interface WalletRewards {
    startingBalance: number;
    victory: number;
    ctfTeamVictory: number;
    consolation: number;
}
