import { FlagTransferData } from '@common/interfaces/pending-transfer.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class FlagTransferService {
    private pendingRequests: Map<string, FlagTransferData> = new Map();

    createRequest(roomId: string, from: string, to: string, isGiving: boolean) {
        this.pendingRequests.set(roomId, { currPlayerName: from, targetPlayerName: to, isGiving });
    }

    getRequest(roomId: string) {
        return this.pendingRequests.get(roomId);
    }

    clearRequest(roomId: string) {
        this.pendingRequests.delete(roomId);
    }

    getPlayersOfRequest(roomId: string) {
        const pending = this.getRequest(roomId);
        if (!pending) return;
        const from = pending.currPlayerName;
        const to = pending.targetPlayerName;
        return { from, to };
    }
}
