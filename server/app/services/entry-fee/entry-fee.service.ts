import { WalletService } from '@app/services/wallet/wallet.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Injectable } from '@nestjs/common';

interface EntryFeePayment {
    playerId: string;
    amount: number;
}

/**
 * Who paid the entry fee of each game, and how much. A payment is kept for the whole game: someone
 * dropping out and coming back is not charged again, and the fees of those who abandoned stay in the
 * pot shared at the end. Only leaving the waiting room before the start gives it back.
 */
@Injectable()
export class EntryFeeService {
    // roomId -> userId -> payment
    private readonly payments = new Map<string, Map<string, EntryFeePayment>>();

    constructor(private readonly walletService: WalletService) {}

    // Null once paid (a free entry always is), or why the player may not enter.
    async debit(userId: string, amount: number): Promise<SocketError | null> {
        const debit = await this.walletService.debitEntryFee(userId, amount);
        if (debit === 'debited') return null;
        return debit === WalletErrorCode.InsufficientFunds
            ? { code: SocketErrorCode.INSUFFICIENT_FUNDS, message: Messages.InsufficientFundsForEntry }
            : { code: SocketErrorCode.SERVER_ERROR, message: Messages.EntryFeeFailed };
    }

    // Gives back a fee debited for an entry that did not go through.
    refund(userId: string, amount: number): Promise<void> {
        return this.walletService.refundEntryFees([{ userId, amount }]);
    }

    hasPaid(roomId: string, userId: string): boolean {
        return this.payments.get(roomId)?.has(userId) ?? false;
    }

    recordPayment(roomId: string, userId: string, playerId: string, amount: number): void {
        const room = this.payments.get(roomId) ?? new Map<string, EntryFeePayment>();
        room.set(userId, { playerId, amount });
        this.payments.set(roomId, room);
    }

    getPot(roomId: string): number {
        return [...(this.payments.get(roomId)?.values() ?? [])].reduce((pot, { amount }) => pot + amount, 0);
    }

    // A player leaving the waiting room, on their own or kicked.
    async refundPlayer(roomId: string, playerId: string): Promise<void> {
        const room = this.payments.get(roomId);
        const payment = [...(room?.entries() ?? [])].find(([, paid]) => paid.playerId === playerId);
        if (!payment) return;

        const [userId, { amount }] = payment;
        room.delete(userId);
        if (room.size === 0) this.payments.delete(roomId);
        await this.walletService.refundEntryFees([{ userId, amount }]);
    }

    // A game cancelled before its start: everyone gets their fee back.
    async refundRoom(roomId: string): Promise<void> {
        const room = this.payments.get(roomId);
        this.payments.delete(roomId);
        if (!room) return;
        await this.walletService.refundEntryFees([...room.entries()].map(([userId, { amount }]) => ({ userId, amount })));
    }

    clear(roomId: string): void {
        this.payments.delete(roomId);
    }
}
