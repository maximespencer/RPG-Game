import { TestBed } from '@angular/core/testing';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { LanguageEnum } from '@common/enums/language.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject } from 'rxjs';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
    let service: ThemeService;
    let authStateSpy: jasmine.SpyObj<AuthStateService>;
    let supabaseSpy: jasmine.SpyObj<SupabaseService>;
    let currentUser$: BehaviorSubject<UserProfile | null>;

    const mockProfile: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
    };

    beforeEach(() => {
        currentUser$ = new BehaviorSubject<UserProfile | null>(mockProfile);
        authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser'], { currentUser$ });
        supabaseSpy = jasmine.createSpyObj('SupabaseService', ['updateProfile']);

        TestBed.configureTestingModule({
            providers: [
                { provide: AuthStateService, useValue: authStateSpy },
                { provide: SupabaseService, useValue: supabaseSpy },
            ],
        });

        document.documentElement.removeAttribute('data-theme');
        service = TestBed.inject(ThemeService);
    });

    afterEach(() => {
        document.documentElement.removeAttribute('data-theme');
    });

    it('applies the signed-in user theme to the document on construction', () => {
        expect(document.documentElement.getAttribute('data-theme')).toBe(ThemeEnum.Dark);
    });

    it('defaults to Dark when there is no account to read a theme from', () => {
        currentUser$.next(null);
        expect(document.documentElement.getAttribute('data-theme')).toBe(ThemeEnum.Dark);
    });

    it('applies a new theme to the document whenever the current user changes', () => {
        currentUser$.next({ ...mockProfile, theme: ThemeEnum.Light });
        expect(document.documentElement.getAttribute('data-theme')).toBe(ThemeEnum.Light);
    });

    it('applies the choice locally first, then persists it on the account', async () => {
        let resolveUpdate!: () => void;
        supabaseSpy.updateProfile.and.returnValue(new Promise<void>((resolve) => (resolveUpdate = resolve)));

        const pending = service.setTheme(ThemeEnum.Light);

        // Applied before the account write resolves - every themed surface updates without waiting
        // on the network.
        expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ theme: ThemeEnum.Light }));
        resolveUpdate();
        await pending;

        expect(supabaseSpy.updateProfile).toHaveBeenCalledWith('user-1', { theme: ThemeEnum.Light });
    });

    it('reverts the local choice and rethrows if the account write fails', async () => {
        const failure = new Error('network error');
        supabaseSpy.updateProfile.and.rejectWith(failure);

        await expectAsync(service.setTheme(ThemeEnum.Light)).toBeRejectedWith(failure);

        expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(jasmine.objectContaining({ theme: ThemeEnum.Dark }));
    });

    it('is a no-op while signed out', async () => {
        currentUser$.next(null);
        authStateSpy.setCurrentUser.calls.reset();

        await service.setTheme(ThemeEnum.Light);

        expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
        expect(supabaseSpy.updateProfile).not.toHaveBeenCalled();
    });

    it('is a no-op when picking the already-active theme', async () => {
        await service.setTheme(ThemeEnum.Dark);

        expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
        expect(supabaseSpy.updateProfile).not.toHaveBeenCalled();
    });
});
