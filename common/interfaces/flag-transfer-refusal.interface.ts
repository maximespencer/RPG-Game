// Why a flag transfer request ended without the flag changing hands, sent to the player it concerns.
// Each client writes the sentence in its own language (3.8.1.6).
export enum FlagTransferRefusalReason {
    Refused = 'refused',
    Abandoned = 'abandoned',
    TimedOut = 'timedOut',
}

export interface FlagTransferRefusal {
    reason: FlagTransferRefusalReason;
    // The other player of the request: who refused, left the game or did not answer.
    playerName: string;
}

export const flagTransferRefusal = (reason: FlagTransferRefusalReason, playerName: string): FlagTransferRefusal => ({ reason, playerName });
