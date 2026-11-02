import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AvatarSelection } from '@app/interfaces/avatar-selection.interface';
import { LanguageEnum } from '@common/enums/language.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { AuthChangeEvent, createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { catchError, firstValueFrom, Observable, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
    providedIn: 'root',
})
export class SupabaseService {
    private supabaseClient?: SupabaseClient;
    private authOperationInProgress = false;
    private realtimeChannelSequence = 0;

    constructor(private readonly http: HttpClient) {}

    onAuthStateChange(): Observable<{ event: AuthChangeEvent; session: Session | null }> {
        return new Observable((observer) => {
            const { data } = this.client.auth.onAuthStateChange((event, session) => {
                observer.next({ event, session });
            });

            return () => data.subscription.unsubscribe();
        });
    }

    async getSession(): Promise<Session | null> {
        const { data } = await this.client.auth.getSession();
        return data.session;
    }

    async signUpWithProfile(email: string, password: string, username: string, avatar: AvatarSelection): Promise<string> {
        const { data, error } = await this.client.auth.signUp({ email, password });
        if (error || !data.user) {
            throw new Error(this.mapSignUpError(error?.message));
        }

        let uploadedPath: string | undefined;
        try {
            if (avatar.kind === 'uploaded') {
                uploadedPath = await this.uploadAvatarFile(data.user.id, avatar.file);
            }
            const predefinedAvatar = avatar.kind === 'predefined' ? avatar.avatar : ProfileAvatarEnum.Profile1;
            await this.createProfile(data.user.id, username, predefinedAvatar, uploadedPath);
        } catch (profileError) {
            if (uploadedPath) await this.removeAvatarFile(uploadedPath).catch(() => undefined);
            await this.rollbackOrphanedSignUp(data.session?.access_token);
            throw profileError;
        }

        // signUp() auto-authenticates the client when email confirmation is disabled. Signing back out
        // here keeps account creation from silently granting a session: the user must still log in
        // through signInWithPassword()/claim_session() to be considered "online".
        if (data.session) {
            await this.client.auth.signOut({ scope: 'local' });
        }

        return data.user.id;
    }

    // Replaces the account avatar: a predefined choice clears any custom photo, an uploaded file
    // replaces it. previousCustomAvatarPath (if any) is removed from Storage once the swap is safe -
    // never before, so a failed upload/update never leaves the account without a working avatar.
    // Returns only the fields that changed, for the caller to merge into its own UserProfile copy.
    async updateAvatar(
        userId: string,
        avatar: AvatarSelection,
        previousCustomAvatarPath?: string | null,
    ): Promise<Pick<UserProfile, 'avatar' | 'customAvatarPath'> | Pick<UserProfile, 'customAvatarPath'>> {
        if (avatar.kind === 'predefined') {
            const { error: clearError } = await this.client
                .from('profiles')
                // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Postgres column name
                .update({ avatar: avatar.avatar, custom_avatar_path: null })
                .eq('id', userId);
            if (clearError) throw new Error(AuthMessages.ProfileUpdateError);
            if (previousCustomAvatarPath) await this.removeAvatarFile(previousCustomAvatarPath).catch(() => undefined);
            return { avatar: avatar.avatar, customAvatarPath: null };
        }

        const path = await this.uploadAvatarFile(userId, avatar.file);
        const { error: updateError } = await this.client
            .from('profiles')
            // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Postgres column name
            .update({ custom_avatar_path: path })
            .eq('id', userId);
        if (updateError) {
            await this.removeAvatarFile(path).catch(() => undefined);
            throw new Error(AuthMessages.ProfileUpdateError);
        }
        if (previousCustomAvatarPath && previousCustomAvatarPath !== path) {
            await this.removeAvatarFile(previousCustomAvatarPath).catch(() => undefined);
        }
        return { customAvatarPath: path };
    }

    getAvatarPublicUrl(path: string): string {
        return this.client.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    }

    // An uploaded photo replaces the predefined avatar wherever the account is shown (3.4.2.2).
    getProfileAvatarUrl(user: UserProfile): string {
        return user.customAvatarPath ? this.getAvatarPublicUrl(user.customAvatarPath) : user.avatar;
    }

    watchProfileChanges(onChange: () => void, onSubscribed: () => void): () => void {
        const channel = this.client
            .channel(`friend-profile-changes-${++this.realtimeChannelSequence}`)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'profiles' }, onChange)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, onChange)
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') onSubscribed();
            });

        return () => {
            void this.client.removeChannel(channel);
        };
    }

    private async uploadAvatarFile(userId: string, file: File): Promise<string> {
        // A unique key per upload, not a fixed one: replacing a photo with another of the same
        // extension would otherwise reuse the exact same public URL, and browsers keep serving the
        // old cached image for that URL even though the Storage object behind it changed.
        const path = `${userId}/avatar-${crypto.randomUUID()}.${this.extensionFor(file)}`;
        const { error } = await this.client.storage.from('avatars').upload(path, file, { contentType: file.type, upsert: true });
        if (error) {
            throw new Error(AuthMessages.AvatarUploadError);
        }
        return path;
    }

    private async removeAvatarFile(path: string): Promise<void> {
        await this.client.storage.from('avatars').remove([path]);
    }

    private extensionFor(file: File): string {
        if (file.type === 'image/png') return 'png';
        if (file.type === 'image/webp') return 'webp';
        return 'jpg';
    }

    async signInWithPassword(identifier: string, password: string): Promise<void> {
        if (this.authOperationInProgress) throw new Error(AuthMessages.ServiceUnavailable);
        this.authOperationInProgress = true;
        try {
            await this.login(identifier, password);
        } finally {
            this.authOperationInProgress = false;
        }
    }

    private async login(identifier: string, password: string): Promise<void> {
        const existing = await this.getSession();
        if (existing) {
            const profile = await this.getProfile(existing.user.id);
            // No profile: the stored login is that of an account deleted since (from another device),
            // simply cleared below - unless the server could not be asked.
            if (!profile && !(await this.isAccountDeleted(existing.user.id))) throw new Error(AuthMessages.ServiceUnavailable);
            // The stored login still holds a live lease. Signing out locally here would throw away the
            // JWT that release_session() is fenced on, holding the account for a full TTL - so refuse,
            // with the same message claim_session() gives further down. The holder is often this very
            // machine, whose previous run was killed.
            if (profile?.isOnline) throw new Error(AuthMessages.AlreadyConnectedElsewhere);
            // A stored JWT may outlive its presence. Clear only that local session, then retry login.
            const { error: signOutError } = await this.client.auth.signOut({ scope: 'local' });
            if (signOutError) throw new Error(AuthMessages.ServiceUnavailable);
        }
        // eslint-disable-next-line @typescript-eslint/naming-convention -- p_identifier is the Postgres RPC's parameter name
        const { data: resolvedEmail, error: resolveError } = await this.client.rpc('resolve_login_email', { p_identifier: identifier });
        if (resolveError) {
            throw new Error(AuthMessages.InvalidCredentials);
        }

        const { error } = await this.client.auth.signInWithPassword({ email: resolvedEmail ?? identifier, password });
        if (error) {
            throw new Error(AuthMessages.InvalidCredentials);
        }

        try {
            await this.claimSession();
        } catch (claimError) {
            // Never release the reservation or revoke other sessions after a refused claim.
            await this.client.auth.signOut({ scope: 'local' });
            throw claimError;
        }
    }

    async signOut(): Promise<void> {
        if (this.authOperationInProgress) throw new Error(AuthMessages.ServiceUnavailable);
        this.authOperationInProgress = true;
        try {
            await this.closeSession();
        } finally {
            this.authOperationInProgress = false;
        }
    }

    // Sequential, never Promise.all: signOut() revokes the very token that authorises
    // release_session(). Racing them let the RPC land with a dead JWT, where auth.uid() is null and
    // the release silently matched nothing - holding the account for a full TTL after a perfectly
    // clean logout. Both still run even if the first one fails, and the first failure is the one
    // reported.
    private async closeSession(): Promise<void> {
        if (!(await this.getSession())) return;

        let failure: unknown;
        try {
            await this.releaseSession();
        } catch (error) {
            failure = error;
        }
        try {
            const { error } = await this.client.auth.signOut({ scope: 'local' });
            if (error) throw new Error(AuthMessages.ServiceUnavailable);
        } catch (error) {
            failure ??= error;
        }
        if (failure) throw failure;
    }

    // A login stored on this machine can outlive its account, deleted from another device: the profile
    // row is gone. Throws when the server cannot be asked, so an outage is never taken for a deletion.
    async isAccountDeleted(userId: string): Promise<boolean> {
        const { data, error } = await this.client.from('profiles').select('id').eq('id', userId).maybeSingle();
        if (error) throw new Error(AuthMessages.ServiceUnavailable);
        return !data;
    }

    // Forgets the login stored on this machine only. Nothing to release: its account no longer exists.
    async clearLocalSession(): Promise<void> {
        await this.client.auth.signOut({ scope: 'local' });
    }

    async getProfile(userId: string): Promise<UserProfile | null> {
        // is_online is not a stored column but a computed field (migration 0004): it asks the session
        // lease on every read, so it is never stale - and, like any computed field, only comes back
        // when named in the select.
        const { data, error } = await this.client
            .from('profiles')
            .select('id, username, avatar, is_online, custom_avatar_path, theme, language, name_color')
            .eq('id', userId)
            .single();
        if (error || !data) return null;

        // Email is not a `profiles` column - it lives only in Supabase's own `auth.users`.
        const { data: userData } = await this.client.auth.getUser();

        return {
            id: data.id,
            username: data.username,
            avatar: data.avatar,
            isOnline: data.is_online,
            // Older rows predating the theme/language columns (or a select/test double that omits them)
            // default to the same value the DB column does.
            theme: data.theme ?? ThemeEnum.Dark,
            language: data.language ?? LanguageEnum.French,
            customAvatarPath: data.custom_avatar_path,
            nameColor: data.name_color ?? null,
            email: userData.user?.email,
        };
    }

    // Equips a username color bought in the boutique (a name-color item id), or the default color
    // with null. The database refuses a color the account does not own.
    async updateNameColor(userId: string, nameColor: string | null): Promise<void> {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- name_color is the Postgres column name
        const { error } = await this.client.from('profiles').update({ name_color: nameColor }).eq('id', userId);
        if (error) throw new Error(AuthMessages.ProfileUpdateError);
    }

    async updateProfile(
        userId: string,
        changes: { username?: string; avatar?: ProfileAvatarEnum; theme?: ThemeEnum; language?: LanguageEnum },
    ): Promise<void> {
        const { error } = await this.client.from('profiles').update(changes).eq('id', userId);
        if (error) {
            throw new Error(AuthMessages.ProfileUpdateError);
        }
    }

    async updatePassword(newPassword: string): Promise<void> {
        const { error } = await this.client.auth.updateUser({ password: newPassword });
        if (error) {
            throw new Error(AuthMessages.ProfileUpdateError);
        }
    }

    // Goes through our own server (not Supabase directly): Supabase's own email-change
    // flow requires clicking a confirmation link before the address actually changes,
    // which this app has no use for. Our server uses the admin client to force-confirm
    // it instead, the same way delete-account uses it for an operation the client's own
    // session isn't allowed to do directly.
    async updateEmail(newEmail: string): Promise<void> {
        const session = await this.getSession();
        if (!session) {
            throw new Error(AuthMessages.ProfileUpdateError);
        }
        try {
            await firstValueFrom(
                this.http.patch<void>(
                    `${environment.serverUrl}/api/auth/email`,
                    { email: newEmail },
                    // eslint-disable-next-line @typescript-eslint/naming-convention -- standard HTTP header name
                    { headers: { Authorization: `Bearer ${session.access_token}` } },
                ),
            );
        } catch {
            throw new Error(AuthMessages.ProfileUpdateError);
        }
    }

    async checkUsernameAvailable(username: string): Promise<boolean> {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- p_username is the Postgres RPC's parameter name
        const { data, error } = await this.client.rpc('check_username_available', { p_username: username });
        return !error && data === true;
    }

    async checkEmailAvailable(email: string): Promise<boolean> {
        // eslint-disable-next-line @typescript-eslint/naming-convention -- p_email is the Postgres RPC's parameter name
        const { data, error } = await this.client.rpc('check_email_available', { p_email: email });
        return !error && data === true;
    }

    async softDeleteOwnProfile(): Promise<void> {
        const { error } = await this.client.rpc('soft_delete_own_profile');
        if (error) {
            throw new Error(AuthMessages.DeleteGenericError);
        }
    }

    finalizeAccountDeletion(accessToken: string): Observable<void> {
        return this.http
            .delete<void>(`${environment.serverUrl}/api/auth/delete-account`, {
                // eslint-disable-next-line @typescript-eslint/naming-convention -- standard HTTP header name
                headers: { Authorization: `Bearer ${accessToken}` },
            })
            .pipe(catchError(() => throwError(() => new Error(AuthMessages.DeleteGenericError))));
    }

    private async claimSession(): Promise<void> {
        const { error } = await this.client.rpc('claim_session');
        if (!error) return;

        if (error.message !== 'ACCOUNT_ALREADY_ONLINE') {
            throw new Error(AuthMessages.ServiceUnavailable);
        }

        throw new Error(AuthMessages.AlreadyConnectedElsewhere);
    }

    private async releaseSession(): Promise<void> {
        // Fenced server-side by this login's token: a stale client calling this after another device
        // took the account over deletes nothing and returns false. That is not a failure - only the
        // RPC itself not landing is, and the caller needs to hear about that one.
        const { error } = await this.client.rpc('release_session');
        if (error) throw new Error(AuthMessages.ServiceUnavailable);
    }

    private async createProfile(id: string, username: string, avatar: ProfileAvatarEnum, customAvatarPath?: string): Promise<void> {
        // No is_online: presence is derived from the session lease (migration 0004), and the column it
        // used to be written to no longer exists - sending it would make PostgREST refuse the insert.
        const { error } = await this.client.from('profiles').insert({
            id,
            username,
            avatar,
            // eslint-disable-next-line @typescript-eslint/naming-convention -- custom_avatar_path is the Postgres column name
            ...(customAvatarPath ? { custom_avatar_path: customAvatarPath } : {}),
        });
        if (error) {
            throw new Error(AuthMessages.SignupGenericError);
        }
    }

    // auth.signUp() already created the auth.users row by the time createProfile() can fail; without this,
    // that email is stuck reading as taken (see check_email_available) with no profile to match it.
    // Only possible when signUp() returned a session, i.e. email confirmation is disabled on the project -
    // otherwise there's no access token yet to authorize the cleanup and the row must be removed manually.
    private async rollbackOrphanedSignUp(accessToken?: string): Promise<void> {
        if (!accessToken) return;

        try {
            await firstValueFrom(this.finalizeAccountDeletion(accessToken));
        } catch {
            // Best-effort: the profile-creation error is what the user needs to see, not a cleanup failure.
        }
    }

    private mapSignUpError(message?: string): string {
        if (message?.toLowerCase().includes('already registered')) {
            return AuthMessages.EmailTaken;
        }
        return AuthMessages.SignupGenericError;
    }

    // Lazy, like SocketClientService.ensureSocketConnected(): avoids crashing at startup while supabaseUrl/supabaseAnonKey are still unset in environment.ts.
    private get client(): SupabaseClient {
        if (!this.supabaseClient) {
            try {
                this.supabaseClient = createClient(environment.supabaseUrl, environment.supabaseAnonKey);
            } catch {
                throw new Error(AuthMessages.ServiceUnavailable);
            }
        }
        return this.supabaseClient;
    }
}
