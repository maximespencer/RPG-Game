import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { Test, TestingModule } from '@nestjs/testing';
import { Socket } from 'socket.io';
import { PresenceGateway } from './presence.gateway';

// The gateway only routes sockets to SessionPresenceService; the lease rules themselves are
// covered in session-presence.service.spec.ts.
describe('PresenceGateway', () => {
    let gateway: PresenceGateway;
    let presence: { identify: jest.Mock; forget: jest.Mock };
    let mockClient: Partial<Socket>;

    beforeEach(async () => {
        presence = { identify: jest.fn(), forget: jest.fn() };
        mockClient = { id: 'socket123', join: jest.fn(), emit: jest.fn(), data: {} };

        const module: TestingModule = await Test.createTestingModule({
            providers: [PresenceGateway, { provide: SessionPresenceService, useValue: presence }],
        }).compile();

        gateway = module.get(PresenceGateway);
    });

    describe('handleWatchSession', () => {
        it('should ack success once the socket is identified, without joining any room', async () => {
            presence.identify.mockResolvedValue(true);

            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'valid-token' })).toEqual({ ok: true });
            expect(presence.identify).toHaveBeenCalledWith(mockClient, 'valid-token');
            expect(mockClient.join).not.toHaveBeenCalled();
        });

        it('should ack failure when the socket is refused', async () => {
            presence.identify.mockResolvedValue(false);

            expect(await gateway.handleWatchSession(mockClient as Socket, { accessToken: 'bad' })).toEqual({ ok: false });
        });

        it('should pass a missing body through as a missing token rather than throwing', async () => {
            presence.identify.mockResolvedValue(false);

            expect(await gateway.handleWatchSession(mockClient as Socket, undefined)).toEqual({ ok: false });
            expect(presence.identify).toHaveBeenCalledWith(mockClient, undefined);
        });
    });

    describe('handleDisconnect', () => {
        it('should hand every disconnecting socket to the presence service', () => {
            gateway.handleDisconnect(mockClient as Socket);

            expect(presence.forget).toHaveBeenCalledWith(mockClient);
        });
    });
});
