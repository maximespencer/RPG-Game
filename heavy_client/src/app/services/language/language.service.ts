import { Injectable, inject } from '@angular/core';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { TranslateService } from '@ngx-translate/core';

const STORAGE_KEY = 'app-language';

// Unlike ThemeService, the language has to be choosable "dès le lancement de l'application, même
// avant une authentification" (spec), so it cannot live only on the account: this keeps a
// device-local choice (localStorage) that applies before sign-in. Once signed in, the account's
// language always wins, even over a choice made on the welcome page.
@Injectable({
    providedIn: 'root',
})
export class LanguageService {
    private readonly authStateService = inject(AuthStateService);
    private readonly supabaseService = inject(SupabaseService);
    private readonly translateService = inject(TranslateService);

    constructor() {
        this.translateService.addLangs([LanguageEnum.French, LanguageEnum.English]);
        this.apply(this.readStored() ?? LanguageEnum.French);
        this.authStateService.currentUser$.subscribe((user) => this.syncFromAccount(user));
    }

    get current(): LanguageEnum {
        return (this.translateService.getCurrentLang() as LanguageEnum | null) ?? LanguageEnum.French;
    }

    async setLanguage(language: LanguageEnum): Promise<void> {
        if (this.current === language) return;
        this.apply(language);

        const user = this.authStateService.currentUser$.value;
        if (!user || user.language === language) return;
        await this.pushToAccount(user, language);
    }

    private syncFromAccount(user: UserProfile | null): void {
        if (user) this.apply(user.language);
    }

    private async pushToAccount(user: UserProfile, language: LanguageEnum): Promise<void> {
        const previous = user.language;
        this.authStateService.setCurrentUser({ ...user, language });
        try {
            await this.supabaseService.updateProfile(user.id, { language });
        } catch (error) {
            this.authStateService.setCurrentUser({ ...user, language: previous });
            throw error;
        }
    }

    private apply(language: LanguageEnum): void {
        if (this.translateService.getCurrentLang() === language) return;
        this.translateService.use(language);
        localStorage.setItem(STORAGE_KEY, language);
    }

    private readStored(): LanguageEnum | null {
        const stored = localStorage.getItem(STORAGE_KEY);
        return stored === LanguageEnum.French || stored === LanguageEnum.English ? (stored as LanguageEnum) : null;
    }
}
