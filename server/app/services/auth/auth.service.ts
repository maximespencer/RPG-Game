import { AuthEvents } from '@app/constants/auth-events';
import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

// One authenticated login (one device). Distinct from the account: `userId` answers "who", and
// `authSessionId` answers "which of that account's clients", which is what every session write
// has to be fenced by so a stale client can never act on a newer client's lease.
export interface SessionContext {
    userId: string;
    authSessionId: string | null;
}

// The verdicts of public.session_status().
export enum SessionStatus {
    Current = 'current',
    Superseded = 'superseded',
    Expired = 'expired',
}

export interface AccountIdentity {
    username: string;
    avatar: string;
    // The equipped username color: a name-color item id, null for the default color.
    nameColor: string | null;
}

@Injectable()
export class AuthService {

    constructor(
        private readonly eventEmitter: EventEmitter2,
        private readonly supabaseAdmin: SupabaseAdminService,
    ) {}

    // Requires the service_role key to permanently delete the auth.users row and free the email; must never run client-side.
    async deleteAccount(accessToken: string): Promise<void> {
        const user = await this.verifyAccessToken(accessToken);

        const { error: deleteError } = await this.supabaseAdmin.client.auth.admin.deleteUser(user);

        if (deleteError) {
            throw new InternalServerErrorException('Impossible de supprimer le compte');
        }

        await this.removeAvatarFiles(user);
        // Maps live in Mongo, out of reach of Supabase cascades. The listener is best-effort and never throws.
        this.eventEmitter.emit(AuthEvents.AccountDeleted, user);
    }

    // email_confirm bypasses Supabase's email-change confirmation link entirely - the client's own
    // session can't do this, hence the admin client. Requires the service_role key.
    async updateEmail(userId: string, email: string): Promise<void> {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- email_confirm is the Supabase admin API's field name
        const { error } = await this.supabaseAdmin.client.auth.admin.updateUserById(userId, { email, email_confirm: true });
        if (error) {
            throw new InternalServerErrorException('Impossible de mettre à jour le courriel');
        }
    }

    // Storage objects are only path-prefixed by the user's id, not foreign-keyed to auth.users - so
    // nothing cascades when the row above is deleted. Best-effort and only after that delete
    // succeeds: a cleanup failure must never block account deletion, and it must never run against
    // an account that, in the end, was not actually deleted.
    private async removeAvatarFiles(userId: string): Promise<void> {
        try {
            const { data, error } = await this.supabaseAdmin.client.storage.from('avatars').list(userId);
            if (error || !data?.length) {
                return;
            }

            await this.supabaseAdmin.client.storage.from('avatars').remove(data.map((file) => `${userId}/${file.name}`));
        } catch {
            // Best-effort: an orphaned file under a now-unreachable id is an acceptable trade-off.
        }
    }

    // Map owners are shown by username, which users can change: resolved on every read, never copied into Mongo.
    async getUsernamesByIds(ids: string[]): Promise<Record<string, string>> {
        if (ids.length === 0) return {};

        const { data, error } = await this.supabaseAdmin.client.from('profiles').select('id, username').in('id', ids);
        if (error) {
            throw new InternalServerErrorException('Impossible de récupérer les pseudonymes');
        }

        return Object.fromEntries((data ?? []).map((row: { id: string; username: string }) => [row.id, row.username]));
    }

    // What a player is shown as in a game (3.5.1.9, 3.4.1.4): read from the account on every
    // create/join, never taken from the client. The avatar is the uploaded photo's public URL when
    // there is one, the predefined avatar's path otherwise.
    async getAccountIdentity(userId: string): Promise<AccountIdentity> {
        const { data, error } = await this.supabaseAdmin.client
            .from('profiles')
            .select('username, avatar, custom_avatar_path, name_color')
            .eq('id', userId)
            .maybeSingle();
        if (error || !data) {
            throw new InternalServerErrorException('Impossible de récupérer le profil');
        }

        const avatar = data.custom_avatar_path
            ? this.supabaseAdmin.client.storage.from('avatars').getPublicUrl(data.custom_avatar_path).data.publicUrl
            : data.avatar;
        return { username: data.username, avatar, nameColor: data.name_color ?? null };
    }

    async verifyAccessToken(accessToken: string): Promise<string> {
        if (!accessToken) {
            throw new UnauthorizedException('Jeton de session manquant');
        }

        const {
            data: { user },
            error: getUserError,
        } = await this.supabaseAdmin.client.auth.getUser(accessToken);

        if (getUserError || !user) {
            throw new UnauthorizedException('Jeton de session invalide');
        }

        return user.id;
    }

    async verifySession(accessToken: string): Promise<SessionContext> {
        const userId = await this.verifyAccessToken(accessToken);

        return { userId, authSessionId: AuthService.readAuthSessionId(accessToken) };
    }

    // Whether this login still holds its account and, when it does not, whether another device
    // took it or the lease merely lapsed: only the first is worth telling the user about as such.
    async sessionStatus(userId: string, authSessionId: string | null): Promise<SessionStatus> {
        const { data, error } = await this.supabaseAdmin.client.rpc('session_status', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_user_id: userId,
            p_auth_session_id: authSessionId,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error || !Object.values(SessionStatus).includes(data)) {
            throw new InternalServerErrorException('Impossible de vérifier la session');
        }

        return data as SessionStatus;
    }

    // Renews the lease of every socket the gateway currently holds, in one round trip, and
    // returns the user ids whose renewal was refused - superseded by another device, or already
    // expired. Those sockets no longer speak for the account and must be dropped.
    async touchSessions(sessions: SessionContext[]): Promise<string[]> {
        if (sessions.length === 0) {
            return [];
        }

        const { data, error } = await this.supabaseAdmin.client.rpc('touch_sessions', {
            // eslint-disable-next-line @typescript-eslint/naming-convention -- p_sessions is the Postgres RPC's parameter name
            p_sessions: sessions.map(({ userId, authSessionId }) => ({ userId, authSessionId })),
        });

        if (error) {
            throw new InternalServerErrorException('Impossible de renouveler les sessions');
        }

        return (data ?? []) as string[];
    }

    async releaseSessionForUser(userId: string, authSessionId: string | null): Promise<void> {
        const { error } = await this.supabaseAdmin.client.rpc('release_session_for', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_user_id: userId,
            p_auth_session_id: authSessionId,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error) {
            throw new InternalServerErrorException('Impossible de libérer la session');
        }
    }

    private static readAuthSessionId(accessToken: string): string | null {
        try {
            const payload = accessToken.split('.')[1];
            if (!payload) {
                return null;
            }

            const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
            return typeof claims?.session_id === 'string' ? claims.session_id : null;
        } catch {
            return null;
        }
    }
}
