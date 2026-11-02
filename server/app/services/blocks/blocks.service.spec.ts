import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BlocksService } from './blocks.service';

describe('BlocksService notices', () => {
    it.each(['block', 'unblock'] as const)('keeps %s invalidation silent for the affected account', async (action) => {
        const admin = { client: { rpc: jest.fn().mockResolvedValue({ error: null }) } };
        const presence = { emitToUser: jest.fn() };
        const events = { emit: jest.fn() };
        const service = new BlocksService(
            admin as unknown as SupabaseAdminService,
            presence as unknown as SessionPresenceService,
            events as unknown as EventEmitter2,
        );
        await service[action]('actor', 'target');
        expect(presence.emitToUser).toHaveBeenCalledWith('actor', FRIENDS_CHANGED_EVENT, { kind: 'blockingChanged', silent: false });
        expect(presence.emitToUser).toHaveBeenCalledWith('target', FRIENDS_CHANGED_EVENT, { kind: 'blockingChanged', silent: true });
    });
    it('uses active pairs rather than message timestamps for live visibility', async () => {
        const service = new BlocksService({} as SupabaseAdminService, {} as SessionPresenceService, {} as EventEmitter2);
        const pairs = jest.spyOn(service, 'pairs').mockResolvedValue([{ id: 'block', blockerId: 'actor', blockedId: 'target' }]);
        await expect(service.hiddenMessagePeers('actor')).resolves.toEqual(new Set(['target']));
        pairs.mockResolvedValue([]);
        await expect(service.hiddenMessagePeers('actor')).resolves.toEqual(new Set());
    });

});
