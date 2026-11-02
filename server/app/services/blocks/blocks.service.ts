/* eslint-disable @typescript-eslint/naming-convention -- Supabase RPC arguments use database column names. */
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { SessionPresenceService } from '@app/services/session-presence/session-presence.service';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';
import { FriendProfileSummary } from '@common/interfaces/friends/friends.interface';
import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

export const BLOCKS_CHANGED_EVENT = 'blocks.changed';
export interface BlockPair {
    id: string;
    blockerId: string;
    blockedId: string;
}

@Injectable()
export class BlocksService {
    constructor(
        private readonly admin: SupabaseAdminService,
        private readonly presence: SessionPresenceService,
        private readonly events: EventEmitter2,
    ) {}

    async pairs(userId: string): Promise<BlockPair[]> {
        const { data, error } = await this.admin.client
            .from('user_blocks')
            .select('id, blocker_id, blocked_id')
            .is('ended_at', null)
            .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
        if (error) throw new InternalServerErrorException('Unable to read blocking state');
        return (data ?? []).map((row) => ({ id: row.id, blockerId: row.blocker_id, blockedId: row.blocked_id }));
    }

    async hiddenMessagePeers(userId: string, createdAt: string): Promise<Set<string>> {
        const { data, error } = await this.admin.client
            .from('user_blocks')
            .select('blocker_id, blocked_id')
            .or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`)
            .lte('created_at', createdAt)
            .or(`ended_at.is.null,ended_at.gt.${createdAt}`);
        if (error) throw new InternalServerErrorException('Unable to check message visibility');
        return new Set((data ?? []).map((p) => (p.blocker_id === userId ? p.blocked_id : p.blocker_id)));
    }

    async list(userId: string): Promise<FriendProfileSummary[]> {
        const { data, error } = await this.admin.client
            .from('user_blocks')
            .select('profile:profiles!user_blocks_blocked_id_fkey(id, username, avatar, custom_avatar_path, name_color, is_deleted)')
            .eq('blocker_id', userId)
            .is('ended_at', null);
        if (error) throw new InternalServerErrorException('Unable to read blocked users');
        return (data ?? [])
            .flatMap((row) => {
                const p = Array.isArray(row.profile) ? row.profile[0] : row.profile;
                return !p || p.is_deleted
                    ? []
                    : [
                          {
                              id: p.id,
                              username: p.username,
                              avatar: p.avatar,
                              customAvatarPath: p.custom_avatar_path,
                              nameColor: p.name_color,
                              isOnline: false,
                          },
                      ];
            })
            .sort((a, b) => a.username.localeCompare(b.username));
    }

    async block(userId: string, targetId: string): Promise<void> {
        if (userId === targetId) throw new BadRequestException('Cannot block yourself');
        const { error } = await this.admin.client.rpc('block_user', { p_blocker_id: userId, p_blocked_id: targetId });
        if (error?.message.includes('TARGET_NOT_FOUND')) throw new NotFoundException('Profile not found');
        if (error) throw new InternalServerErrorException('Unable to block user');
        this.notify(userId, targetId);
    }

    async unblock(userId: string, targetId: string): Promise<void> {
        const { error } = await this.admin.client.rpc('unblock_user', { p_blocker_id: userId, p_blocked_id: targetId });
        if (error) throw new InternalServerErrorException('Unable to unblock user');
        this.notify(userId, targetId);
    }

    private notify(userId: string, targetId: string): void {
        this.presence.emitToUser(userId, FRIENDS_CHANGED_EVENT, { kind: 'blockingChanged', silent: false });
        this.presence.emitToUser(targetId, FRIENDS_CHANGED_EVENT, { kind: 'blockingChanged', silent: true });
        this.events.emit(BLOCKS_CHANGED_EVENT);
    }
}
