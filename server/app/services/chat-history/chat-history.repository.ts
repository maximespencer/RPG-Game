import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { DELETED_SENDER_NAME, GENERAL_CHANNEL_ID, MAX_MESSAGE_LENGTH } from '@common/constants/consts';
import { ChatHistoryPage } from '@common/interfaces/chat-history.interface';
import { ChatMessage } from '@common/interfaces/chat-message.interface';
import { Injectable, InternalServerErrorException } from '@nestjs/common';

const HISTORY_PAGE_SIZE = 100;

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

    async getPage(roomId: string, beforeId?: number): Promise<ChatHistoryPage> {
        let query = this.supabaseAdmin.client
            .from('chat_messages')
            .select('id, sender_id, content, created_at, profiles:sender_id(username, avatar, custom_avatar_path)')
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

    async deleteGameChannel(roomId: string): Promise<void> {
        if (!roomId || roomId === GENERAL_CHANNEL_ID) return;
        const { error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .delete()
            .eq('id', roomId)
            .eq('kind', 'game');
        if (error) throw new InternalServerErrorException('Impossible de supprimer le canal de partie');
    }

    private async ensureChannel(roomId: string): Promise<void> {
        if (roomId === GENERAL_CHANNEL_ID) return;
        const { error } = await this.supabaseAdmin.client
            .from('chat_channels')
            .upsert({ id: roomId, kind: 'game' }, { onConflict: 'id', ignoreDuplicates: true });
        if (error) throw new InternalServerErrorException('Impossible de créer le canal');
    }

    private async getIdentity(userId: string): Promise<ChatSenderProfile> {
        const { data, error } = await this.supabaseAdmin.client
            .from('profiles')
            .select('username, avatar, custom_avatar_path')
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
