import { TestBed } from '@angular/core/testing';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
    let service: LanguageService;
    let translate: TranslateService;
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
        localStorage.removeItem('app-language');
        currentUser$ = new BehaviorSubject<UserProfile | null>(null);
        authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser'], { currentUser$ });
        supabaseSpy = jasmine.createSpyObj('SupabaseService', ['updateProfile']);
        supabaseSpy.updateProfile.and.resolveTo();

        TestBed.configureTestingModule({
            providers: [
                { provide: AuthStateService, useValue: authStateSpy },
                { provide: SupabaseService, useValue: supabaseSpy },
                provideTranslateService(),
            ],
        });

        translate = TestBed.inject(TranslateService);
        service = TestBed.inject(LanguageService);
    });

    afterEach(() => {
        localStorage.removeItem('app-language');
    });

    it('applies the account language on login, over a language picked before signing in', async () => {
        await service.setLanguage(LanguageEnum.English);

        currentUser$.next(mockProfile);

        expect(translate.getCurrentLang()).toBe(LanguageEnum.French);
        expect(localStorage.getItem('app-language')).toBe(LanguageEnum.French);
    });

    it('does not push a language picked before signing in to the account', async () => {
        await service.setLanguage(LanguageEnum.English);

        currentUser$.next(mockProfile);

        expect(supabaseSpy.updateProfile).not.toHaveBeenCalled();
        expect(authStateSpy.setCurrentUser).not.toHaveBeenCalled();
    });

    it('persists a language picked while signed in on the account', async () => {
        currentUser$.next(mockProfile);

        await service.setLanguage(LanguageEnum.English);

        expect(translate.getCurrentLang()).toBe(LanguageEnum.English);
        expect(supabaseSpy.updateProfile).toHaveBeenCalledWith('user-1', { language: LanguageEnum.English });
    });
});
