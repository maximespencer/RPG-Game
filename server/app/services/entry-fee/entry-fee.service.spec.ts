import { WalletService } from '@app/services/wallet/wallet.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { EntryFeeService } from './entry-fee.service';

const ENTRY_FEE = 30;

describe('EntryFeeService', () => {
    const debitEntryFee = jest.fn();
    const refundEntryFees = jest.fn();
    let service: EntryFeeService;

    beforeEach(() => {
        jest.clearAllMocks();
        debitEntryFee.mockResolvedValue('debited');
        refundEntryFees.mockResolvedValue(undefined);
        service = new EntryFeeService({ debitEntryFee, refundEntryFees } as unknown as WalletService);
    });

    describe('debit', () => {
        it('lets a player who paid in', async () => {
            await expect(service.debit('user-1', ENTRY_FEE)).resolves.toBeNull();
            expect(debitEntryFee).toHaveBeenCalledWith('user-1', ENTRY_FEE);
        });

        it('tells a player who cannot pay why', async () => {
            debitEntryFee.mockResolvedValue(WalletErrorCode.InsufficientFunds);

            await expect(service.debit('user-1', ENTRY_FEE)).resolves.toEqual({
                code: SocketErrorCode.INSUFFICIENT_FUNDS,
                message: Messages.InsufficientFundsForEntry,
            });
        });

        it('reports a debit that failed on the server side', async () => {
            debitEntryFee.mockResolvedValue('failed');

            await expect(service.debit('user-1', ENTRY_FEE)).resolves.toEqual({
                code: SocketErrorCode.SERVER_ERROR,
                message: Messages.EntryFeeFailed,
            });
        });
    });

    it('gives back a fee debited for an entry that did not go through', async () => {
        await service.refund('user-1', ENTRY_FEE);

        expect(refundEntryFees).toHaveBeenCalledWith([{ userId: 'user-1', amount: ENTRY_FEE }]);
    });

    it('remembers who paid for a game, and how much is in its pot', () => {
        service.recordPayment('room-1', 'user-1', 'player-1', ENTRY_FEE);
        service.recordPayment('room-1', 'user-2', 'player-2', ENTRY_FEE);

        expect(service.hasPaid('room-1', 'user-1')).toBe(true);
        expect(service.hasPaid('room-2', 'user-1')).toBe(false);
        expect(service.getPot('room-1')).toBe(ENTRY_FEE * 2);
        expect(service.getPot('room-2')).toBe(0);
    });

    it('gives a player leaving the waiting room their fee back, once', async () => {
        service.recordPayment('room-1', 'user-1', 'player-1', ENTRY_FEE);
        service.recordPayment('room-1', 'user-2', 'player-2', ENTRY_FEE);

        await service.refundPlayer('room-1', 'player-2');
        await service.refundPlayer('room-1', 'player-2');

        expect(refundEntryFees).toHaveBeenCalledTimes(1);
        expect(refundEntryFees).toHaveBeenCalledWith([{ userId: 'user-2', amount: ENTRY_FEE }]);
        expect(service.hasPaid('room-1', 'user-2')).toBe(false);
        expect(service.getPot('room-1')).toBe(ENTRY_FEE);
    });

    it('gives everyone their fee back when the game is cancelled', async () => {
        service.recordPayment('room-1', 'user-1', 'player-1', ENTRY_FEE);
        service.recordPayment('room-1', 'user-2', 'player-2', ENTRY_FEE);

        await service.refundRoom('room-1');

        expect(refundEntryFees).toHaveBeenCalledWith([
            { userId: 'user-1', amount: ENTRY_FEE },
            { userId: 'user-2', amount: ENTRY_FEE },
        ]);
        expect(service.getPot('room-1')).toBe(0);
    });

    it('refunds nothing for a room nobody paid for', async () => {
        await service.refundRoom('room-1');
        await service.refundPlayer('room-1', 'player-1');

        expect(refundEntryFees).not.toHaveBeenCalled();
    });

    it('forgets a finished game without refunding anyone', () => {
        service.recordPayment('room-1', 'user-1', 'player-1', ENTRY_FEE);

        service.clear('room-1');

        expect(service.getPot('room-1')).toBe(0);
        expect(refundEntryFees).not.toHaveBeenCalled();
    });
});
