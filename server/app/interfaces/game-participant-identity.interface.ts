export interface GameParticipantIdentity {
    userId: string;
    playerId: string;
    currentSocketId?: string;
    isConnected: boolean;
    hasAbandoned: boolean;
}
