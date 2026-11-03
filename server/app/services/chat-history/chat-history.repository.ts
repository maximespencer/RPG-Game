import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { DELETED_SENDER_NAME, GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatHistoryPage } from '@common/interfaces/chat-history.interface';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { UserChatChannel } from '@common/interfaces/user-chat-channel.interface';
import { ChatIdentity } from '@common/interfaces/chat-identity.interface';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { randomUUID } from 'crypto';

const HISTORY_PAGE_SIZE = 100;
const USER_CHANNEL_LIST_LIMIT = 100;
const USER_CHANNEL_NAME_MAX_LENGTH = 50;

/* eslint-disable @typescript-eslint/naming-convention -- database rows are snake_case */
interface ChatMessageRow {
    id: number;
    sender_id: string | null;
    content: string;
    created_at: string;
    profiles?: ChatSenderProfile | ChatSenderProfile[] | null;
}

interface ChatSenderProfile {
    username: string;
    avatar: string;
    custom_avatar_path: string | null;
    name_color: string | null;
}

interface UserChannelRow {
    id: string;
    name: string;
    created_by: string;
    created_at: string;
}
/* eslint-enable @typescript-eslint/naming-convention */

@Injectable()
export class ChatHistoryRepository {
    constructor(private readonly supabaseAdmin: SupabaseAdminService) {}

    async save(roomId: string, senderId: string, message: ChatMessage): Promise<ChatMessage> {
        await this.ensureChannel(roomId);
        const content = message.content.trim();
        if (!content || content.length > MAX_MESSAGE_LENGTH) throw new InternalServerErrorException('Message invalide');
        const identity = await this.getIdentity(senderId);

        const { data, error } = await this.supabaseAdmin.client
            .from('chat_messages')
            .insert({
                /* eslint-disable @typescript-eslint/naming-convention -- database columns are snake_case */
                channel_id: roomId,
                sender_id: senderId,
                /* eslint-enable @typescript-eslint/naming-convention */
                content,
            })
            .select('id, sender_id, content, created_at')
            .single();
        if (error || !data) throw new InternalServerErrorException('Impossible d\u2019enregistrer le message');
        return this.toMessage(data as ChatMessageRow, identity);
    }

    async getPage(roomId: string, beforeId: number | undefined, userId: string): Promise<ChatHistoryPage> {
        let query = this.supabaseAdmin.client
            // eslint-disable-next-line @typescript-eslint/naming-convention -- database RPC arguments
            .rpc('visible_chat_messages', { p_user_id: userId, p_channel_id: roomId, p_before_id: beforeId ?? null })
            .select('id, sender_id, content, created_at, profiles:sender_id(username, avatar, custom_avatar_path, name_color)')
            .eq('channel_id', roomId)
            .order('id', { ascending: false })
            .limit(HISTORY_PAGE_SIZE + 1);
        if (beforeId !== undefined) query = query.lt('id', beforeId);
        const { data, error } = await query;
        if (error) throw new InternalServerErrorException('Impossible de récupérer l\u2019historique');

        const rows = (data ?? []) as unknown as ChatMessageRow[];
        const hasMore = rows.length > HISTORY_PAGE_SIZE;
        const pageRows = rows.slice(0, HISTORY_PAGE_SIZE);
        return {
            roomId,
            messages: pageRows.reverse().map((row) => this.toMessage(row)),
            isFirstPage: beforeId === undefined,
            hasMore,
            nextBeforeId: hasMore ? pageRows[0]?.id : undefined,
        };
    }

    async anonymizeSender(userId: string): Promise<void> {
        const { error } = await this.supabaseAdmin.client
            .from('chat_messages')
            // eslint-disable-next-line @typescript-eslint/naming-convention -- database column is snake_case
            .update({ sender_id: null })
            .eq('sender_id', userId);
        if (error) throw new InternalServerErrorException('Impossible d\u2019anonymiser les messages');
    }

    async getChatIdentity(userId: string): Promise<ChatIdentity> {
        const profile = await this.getIdentity(userId);
        return { userId, username: profile.username, avatar: this.avatarUrl(profile) };
    }

    async deleteGameChannel(roomId: string): Promise<void> {
        if (!roomId || roomId === GENERAL_CHANNEL_ID) return;
        const { error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .delete()
            .eq('id', roomId)
            .eq('kind', 'game');
        if (error) throw new InternalServerErrorException('Impossible de supprimer le canal de partie');
    }

    async listUserChannels(userId: string, filter = ''): Promise<UserChatChannel[]> {
        let query = this.supabaseAdmin.client
            .from('chat_channels')
            .select('id, name, created_by, created_at')
            .eq('kind', 'user')
            .order('name')
            .limit(USER_CHANNEL_LIST_LIMIT);
        const normalized = filter.trim();
        if (normalized) query = query.ilike('name', `%${normalized.replace(/[%_]/g, '\\$&')}%`);
        const [{ data: channels, error }, memberIds] = await Promise.all([
            query,
            this.memberChannelIds(userId),
        ]);
        if (error) throw new InternalServerErrorException('Impossible de récupérer les canaux');
        return ((channels ?? []) as UserChannelRow[]).map((row) => this.toUserChannel(row, userId, memberIds));
    }

    async createUserChannel(userId: string, rawName: string): Promise<UserChatChannel> {
        const name = rawName.trim().replace(/\s+/g, ' ');
        if (!name || name.length > USER_CHANNEL_NAME_MAX_LENGTH) throw new Error('invalidName');
        const { data: existing, error: lookupError } = await this.supabaseAdmin.client
            .from('chat_channels')
            .select('id')
            .eq('kind', 'user')
            .ilike('name', name.replace(/[%_]/g, '\\$&'))
            .limit(1);
        if (lookupError) throw new Error('databaseError');
        if (existing?.length) throw new Error('nameTaken');
        const id = `user-channel:${randomUUID()}`;
        const { data, error } = await this.supabaseAdmin.client
            .from('chat_channels')
            // eslint-disable-next-line @typescript-eslint/naming-convention -- database column is snake_case
            .insert({ id, kind: 'user', name, created_by: userId })
            .select('id, name, created_by, created_at')
            .single();
        if (error?.code === '23505') throw new Error('nameTaken');
        if (error || !data) throw new Error('databaseError');
        const { error: memberError } = await this.supabaseAdmin.client
            .from('chat_channel_members')
            // eslint-disable-next-line @typescript-eslint/naming-convention -- database columns are snake_case
            .insert({ channel_id: id, user_id: userId });
        if (memberError) {
            await this.supabaseAdmin.client.from('chat_channels').delete().eq('id', id);
            throw new Error('databaseError');
        }
        return this.toUserChannel(data as UserChannelRow, userId, new Set([id]));
    }

    async joinUserChannel(userId: string, channelId: string): Promise<boolean> {
        if (!(await this.userChannelExists(channelId))) return false;
        const { error } = await this.supabaseAdmin.client
            .from('chat_channel_members')
            // eslint-disable-next-line @typescript-eslint/naming-convention -- database columns are snake_case
            .upsert({ channel_id: channelId, user_id: userId }, { onConflict: 'channel_id,user_id', ignoreDuplicates: true });
        if (error) throw new Error('databaseError');
        return true;
    }

    async leaveUserChannel(userId: string, channelId: string): Promise<boolean> {
        const { data, error } = await this.supabaseAdmin.client
            .from('chat_channel_members')
            .delete()
            .eq('channel_id', channelId)
            .eq('user_id', userId)
            .select('channel_id');
        if (error) throw new Error('databaseError');
        return (data?.length ?? 0) > 0;
    }

    async deleteUserChannel(userId: string, channelId: string): Promise<boolean> {
        const { data, error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .delete()
            .eq('id', channelId)
            .eq('kind', 'user')
            .eq('created_by', userId)
            .select('id');
        if (error) throw new Error('databaseError');
        return (data?.length ?? 0) > 0;
    }

    async memberUserChannelIds(userId: string): Promise<string[]> {
        return [...await this.memberChannelIds(userId)];
    }

    private async ensureChannel(roomId: string): Promise<void> {
        if (roomId === GENERAL_CHANNEL_ID) return;
        const { error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .upsert({ id: roomId, kind: 'game' }, { onConflict: 'id', ignoreDuplicates: true });
        if (error) throw new InternalServerErrorException('Impossible de créer le canal');
    }

    private async userChannelExists(channelId: string): Promise<boolean> {
        const { data, error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .select('id')
            .eq('id', channelId)
            .eq('kind', 'user')
            .maybeSingle();
        if (error) throw new Error('databaseError');
        return !!data;
    }

    private async memberChannelIds(userId: string): Promise<Set<string>> {
        const { data, error } = await this.supabaseAdmin.client
            .from('chat_channel_members')
            .select('channel_id')
            .eq('user_id', userId);
        if (error) throw new InternalServerErrorException('Impossible de récupérer les adhésions');
        return new Set((data ?? []).map((row) => row.channel_id as string));
    }

    private toUserChannel(row: UserChannelRow, userId: string, memberIds: Set<string>): UserChatChannel {
        return {
            id: row.id,
            name: row.name,
            createdBy: row.created_by,
            createdAt: row.created_at,
            isMember: memberIds.has(row.id),
            isOwner: row.created_by === userId,
        };
    }

    private async getIdentity(userId: string): Promise<ChatSenderProfile> {
        const { data, error } = await this.supabaseAdmin.client
            .from('profiles')
            .select('username, avatar, custom_avatar_path, name_color')
            .eq('id', userId)
            .maybeSingle();
        if (error || !data) throw new InternalServerErrorException('Profil introuvable');
        return data as ChatSenderProfile;
    }

    private toMessage(row: ChatMessageRow, senderProfile: ChatSenderProfile | null = this.senderProfile(row)): ChatMessage {
        const createdAt = row.created_at;
        const senderExists = !!row.sender_id && !!senderProfile;
        return {
            id: Number(row.id),
            sender: senderExists ? senderProfile.username : DELETED_SENDER_NAME,
            senderId: row.sender_id ?? undefined,
            senderAvatar: senderExists ? this.avatarUrl(senderProfile) : null,
            senderNameColor: senderExists
                ? (senderProfile.name_color ?? null)
                : null,
            content: row.content,
            createdAt,
            time: createdAt,
        };
    }

    private senderProfile(row: ChatMessageRow): ChatSenderProfile | null {
        if (Array.isArray(row.profiles)) return row.profiles[0] ?? null;
        return row.profiles ?? null;
    }

    private avatarUrl(profile: ChatSenderProfile): string {
        return profile.custom_avatar_path
            ? this.supabaseAdmin.client.storage.from('avatars').getPublicUrl(profile.custom_avatar_path).data.publicUrl
            : profile.avatar;
    }
}
