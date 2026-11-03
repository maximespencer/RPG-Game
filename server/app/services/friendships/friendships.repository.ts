import { FRIEND_SEARCH_RESULT_LIMIT } from '@common/constants/friends.const';
import { AvatarEnum } from '@common/enums/avatar.enum';
import {
    FriendProfileSummary,
    FriendRequestSummary,
    FriendSearchResult,
    FriendsSnapshot,
    PendingRelationship,
} from '@common/interfaces/friends/friends.interface';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { ConflictException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { PostgrestError } from '@supabase/supabase-js';

const PROFILE_COLUMNS = 'id, username, avatar, custom_avatar_path, name_color, is_online, is_deleted';
const RELATIONSHIP_COLUMNS = `
    id,
    requester_id,
    addressee_id,
    status,
    created_at,
    requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS}),
    addressee:profiles!friendships_addressee_id_fkey(${PROFILE_COLUMNS})
`;
const SEARCH_CANDIDATE_LIMIT = 100;
const UNIQUE_VIOLATION_CODE = '23505';

type FriendshipStatus = 'pending' | 'accepted';

/* eslint-disable @typescript-eslint/naming-convention -- Supabase returns database column names verbatim */
interface ProfileRow {
    id: string;
    username: string;
    avatar: AvatarEnum;
    custom_avatar_path: string | null;
    name_color?: string | null;
    is_online: boolean;
    is_deleted: boolean;
}

interface FriendshipRow {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: FriendshipStatus;
    created_at: string;
    requester?: ProfileRow | ProfileRow[] | null;
    addressee?: ProfileRow | ProfileRow[] | null;
}
/* eslint-enable @typescript-eslint/naming-convention */

export type CreateFriendRequestResult =
    | { kind: 'created'; request: FriendRequestSummary }
    | { kind: 'targetNotFound' }
    | { kind: 'requestAlreadySent'; requestId: string }
    | { kind: 'requestAlreadyReceived'; requestId: string }
    | { kind: 'alreadyFriends' };

export type AcceptFriendRequestResult = { kind: 'accepted'; friend: FriendProfileSummary } | { kind: 'notFound' };
export type RejectFriendRequestResult = { kind: 'rejected'; requesterId: string } | { kind: 'notFound' };
export type CancelFriendRequestResult = { kind: 'cancelled'; addresseeId: string } | { kind: 'notFound' };
export type RemoveFriendResult = { kind: 'removed' } | { kind: 'notFound' };

@Injectable()
export class FriendshipsRepository {
    constructor(private readonly supabaseAdmin: SupabaseAdminService) {}

    async getSnapshot(userId: string): Promise<FriendsSnapshot> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .select(RELATIONSHIP_COLUMNS)
            .or(this.pairParticipantFilter(userId));

        this.throwOnError(error, 'Impossible de récupérer les relations d’amitié');

        const friends: FriendProfileSummary[] = [];
        const incomingRequests: FriendRequestSummary[] = [];
        const outgoingRequests: FriendRequestSummary[] = [];

        for (const row of (data ?? []) as unknown as FriendshipRow[]) {
            const isRequester = row.requester_id === userId;
            const counterpart = this.profileFromRelation(isRequester ? row.addressee : row.requester);
            if (!counterpart || counterpart.is_deleted) continue;

            const profile = this.toProfileSummary(counterpart);
            if (row.status === 'accepted') {
                friends.push(profile);
            } else {
                const request = this.toRequestSummary(row, profile);
                (isRequester ? outgoingRequests : incomingRequests).push(request);
            }
        }

        const usernameOrder = (left: FriendProfileSummary, right: FriendProfileSummary) =>
            left.username.localeCompare(right.username, undefined, { sensitivity: 'base' });
        friends.sort(usernameOrder);
        incomingRequests.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        outgoingRequests.sort((left, right) => right.createdAt.localeCompare(left.createdAt));

        return { friends, incomingRequests, outgoingRequests };
    }

    async searchProfiles(userId: string, rawTerm: string): Promise<FriendSearchResult[]> {
        const term = rawTerm.trim();
        const relationships = await this.getRelationshipsForSearch(userId);
        const acceptedIds = relationships.filter((row) => row.status === 'accepted').map((row) => this.counterpartId(row, userId));
        const { data: blocks, error: blockError } = await this.supabaseAdmin.client.from('user_blocks')
            .select('blocker_id, blocked_id').is('ended_at', null).or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`);
        this.throwOnError(blockError, 'Impossible de récupérer les blocages');
        const blockedIds = new Set((blocks ?? []).filter((b) => b.blocker_id === userId).map((b) => b.blocked_id));
        const excludedIds = [userId, ...(blocks ?? []).filter((b) => b.blocked_id === userId).map((b) => b.blocker_id)];
        const escapedTerm = this.escapeLikePattern(term);

        const [exactRows, prefixRows, partialRows] = await Promise.all([
            this.searchProfileRows(escapedTerm, excludedIds, 1),
            this.searchProfileRows(`${escapedTerm}%`, excludedIds, SEARCH_CANDIDATE_LIMIT),
            this.searchProfileRows(`%${escapedTerm}%`, excludedIds, SEARCH_CANDIDATE_LIMIT),
        ]);

        const pendingByProfileId = new Map<string, { direction: PendingRelationship; requestId: string }>();
        for (const row of relationships.filter((relationship) => relationship.status === 'pending')) {
            pendingByProfileId.set(this.counterpartId(row, userId), {
                direction: row.requester_id === userId ? 'outgoing' : 'incoming',
                requestId: row.id,
            });
        }

        const uniqueRows = new Map<string, ProfileRow>();
        [...exactRows, ...prefixRows, ...partialRows].forEach((row) => uniqueRows.set(row.id, row));

        return [...uniqueRows.values()]
            .sort((left, right) => this.compareSearchRows(left, right, term))
            .slice(0, FRIEND_SEARCH_RESULT_LIMIT)
            .map((row) => {
                const pending = pendingByProfileId.get(row.id);
                return {
                    ...this.toProfileSummary(row),
                    isFriend: acceptedIds.includes(row.id),
                    isBlocked: blockedIds.has(row.id),
                    pendingRelationship: pending?.direction ?? 'none',
                    ...(pending && { requestId: pending.requestId }),
                };
            });
    }

    async createRequest(requesterId: string, addresseeId: string): Promise<CreateFriendRequestResult> {
        const target = await this.getActiveProfile(addresseeId);
        if (!target) return { kind: 'targetNotFound' };

        const existing = await this.getRelationship(requesterId, addresseeId);
        if (existing) return this.toExistingPairResult(existing, requesterId);

        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .insert({
                /* eslint-disable @typescript-eslint/naming-convention -- database column names */
                requester_id: requesterId,
                addressee_id: addresseeId,
                /* eslint-enable @typescript-eslint/naming-convention */
            })
            .select('id, created_at')
            .single();

        if (error?.code === UNIQUE_VIOLATION_CODE) {
            const concurrentRelationship = await this.getRelationship(requesterId, addresseeId);
            if (concurrentRelationship) return this.toExistingPairResult(concurrentRelationship, requesterId);
        }
        this.throwOnError(error, 'Impossible d’envoyer la demande d’amitié');

        return {
            kind: 'created',
            request: {
                id: data.id,
                profile: this.toProfileSummary(target),
                createdAt: data.created_at,
            },
        };
    }

    async acceptRequest(addresseeId: string, requestId: string): Promise<AcceptFriendRequestResult> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .update({
                status: 'accepted',
                // eslint-disable-next-line @typescript-eslint/naming-convention -- database column name
                responded_at: new Date().toISOString(),
            })
            .eq('id', requestId)
            .eq('addressee_id', addresseeId)
            .eq('status', 'pending')
            .select(`requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS})`)
            .maybeSingle();

        this.throwOnError(error, 'Impossible d’accepter la demande d’amitié');
        if (!data) return { kind: 'notFound' };

        const requester = this.profileFromRelation((data as unknown as Pick<FriendshipRow, 'requester'>).requester);
        if (!requester || requester.is_deleted) return { kind: 'notFound' };
        return { kind: 'accepted', friend: this.toProfileSummary(requester) };
    }

    async rejectRequest(addresseeId: string, requestId: string): Promise<RejectFriendRequestResult> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .delete()
            .eq('id', requestId)
            .eq('addressee_id', addresseeId)
            .eq('status', 'pending')
            .select('requester_id')
            .maybeSingle();

        this.throwOnError(error, 'Impossible de refuser la demande d’amitié');
        return data ? { kind: 'rejected', requesterId: data.requester_id } : { kind: 'notFound' };
    }

    async cancelRequest(requesterId: string, requestId: string): Promise<CancelFriendRequestResult> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .delete()
            .eq('id', requestId)
            .eq('requester_id', requesterId)
            .eq('status', 'pending')
            .select('addressee_id')
            .maybeSingle();

        this.throwOnError(error, 'Impossible d’annuler la demande d’amitié');
        return data ? { kind: 'cancelled', addresseeId: data.addressee_id } : { kind: 'notFound' };
    }

    async removeFriend(userId: string, friendId: string): Promise<RemoveFriendResult> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .delete()
            .eq('status', 'accepted')
            .or(this.exactPairFilter(userId, friendId))
            .select('id')
            .maybeSingle();

        this.throwOnError(error, 'Impossible de supprimer cette relation d’amitié');
        return data ? { kind: 'removed' } : { kind: 'notFound' };
    }

    async areFriends(userIdA: string, userIdB: string): Promise<boolean> {
        if (userIdA === userIdB) return false;

        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .select('id')
            .eq('status', 'accepted')
            .or(this.exactPairFilter(userIdA, userIdB))
            .limit(1)
            .maybeSingle();

        this.throwOnError(error, 'Impossible de vérifier cette relation d’amitié');
        return Boolean(data);
    }

    async getFriendIds(userId: string): Promise<string[]> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .select('requester_id, addressee_id')
            .eq('status', 'accepted')
            .or(this.pairParticipantFilter(userId));

        this.throwOnError(error, 'Impossible de récupérer les amis à notifier');
        return ((data ?? []) as Pick<FriendshipRow, 'requester_id' | 'addressee_id'>[]).map((row) => this.counterpartId(row, userId));
    }

    private async getRelationshipsForSearch(userId: string): Promise<FriendshipRow[]> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .select('id, requester_id, addressee_id, status, created_at')
            .or(this.pairParticipantFilter(userId));
        this.throwOnError(error, 'Impossible de récupérer les relations d’amitié');
        return (data ?? []) as FriendshipRow[];
    }

    private async searchProfileRows(pattern: string, excludedIds: string[], limit: number): Promise<ProfileRow[]> {
        const { data, error } = await this.supabaseAdmin.client
            .from('profiles')
            .select(PROFILE_COLUMNS)
            .eq('is_deleted', false)
            .not('id', 'in', `(${excludedIds.join(',')})`)
            .ilike('username', pattern)
            .order('username', { ascending: true })
            .limit(limit);
        this.throwOnError(error, 'Impossible de rechercher les profils');
        return (data ?? []) as ProfileRow[];
    }

    private async getActiveProfile(userId: string): Promise<ProfileRow | null> {
        const { data, error } = await this.supabaseAdmin.client
            .from('profiles')
            .select(PROFILE_COLUMNS)
            .eq('id', userId)
            .eq('is_deleted', false)
            .maybeSingle();
        this.throwOnError(error, 'Impossible de récupérer le profil');
        return data as ProfileRow | null;
    }

    private async getRelationship(userIdA: string, userIdB: string): Promise<FriendshipRow | null> {
        const { data, error } = await this.supabaseAdmin.client
            .from('friendships')
            .select('id, requester_id, addressee_id, status, created_at')
            .or(this.exactPairFilter(userIdA, userIdB))
            .maybeSingle();
        this.throwOnError(error, 'Impossible de récupérer la relation d’amitié');
        return data as FriendshipRow | null;
    }

    private toExistingPairResult(row: FriendshipRow, requesterId: string): CreateFriendRequestResult {
        if (row.status === 'accepted') return { kind: 'alreadyFriends' };
        return row.requester_id === requesterId
            ? { kind: 'requestAlreadySent', requestId: row.id }
            : { kind: 'requestAlreadyReceived', requestId: row.id };
    }

    private toProfileSummary(row: ProfileRow): FriendProfileSummary {
        return {
            id: row.id,
            username: row.username,
            avatar: row.avatar,
            customAvatarPath: row.custom_avatar_path,
            isOnline: row.is_online,
            nameColor: row.name_color ?? null,
        };
    }

    private toRequestSummary(row: FriendshipRow, profile: FriendProfileSummary): FriendRequestSummary {
        return { id: row.id, profile, createdAt: row.created_at };
    }

    private profileFromRelation(value: ProfileRow | ProfileRow[] | null | undefined): ProfileRow | null {
        return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
    }

    private counterpartId(row: Pick<FriendshipRow, 'requester_id' | 'addressee_id'>, userId: string): string {
        return row.requester_id === userId ? row.addressee_id : row.requester_id;
    }

    private compareSearchRows(left: ProfileRow, right: ProfileRow, term: string): number {
        const normalizedTerm = term.toLocaleLowerCase();
        const leftName = left.username.toLocaleLowerCase();
        const rightName = right.username.toLocaleLowerCase();
        const rank = (name: string) => (name === normalizedTerm ? 0 : name.startsWith(normalizedTerm) ? 1 : 2);
        return rank(leftName) - rank(rightName) || left.username.localeCompare(right.username, undefined, { sensitivity: 'base' });
    }

    private escapeLikePattern(term: string): string {
        return term.replace(/[\\%_]/g, '\\$&');
    }

    private pairParticipantFilter(userId: string): string {
        return `requester_id.eq.${userId},addressee_id.eq.${userId}`;
    }

    private exactPairFilter(userIdA: string, userIdB: string): string {
        return `and(requester_id.eq.${userIdA},addressee_id.eq.${userIdB}),and(requester_id.eq.${userIdB},addressee_id.eq.${userIdA})`;
    }

    private throwOnError(error: PostgrestError | null, message: string): void {
        if (error?.message.includes('USER_BLOCKED')) {
            throw new ConflictException({ code: 'USER_BLOCKED', message: 'This relationship is unavailable.' });
        }
        if (error) throw new InternalServerErrorException(message);
    }
}
