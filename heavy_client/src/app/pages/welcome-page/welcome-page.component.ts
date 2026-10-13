import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { LanguageService } from '@app/services/language/language.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { TranslatePipe } from '@ngx-translate/core';

// What a page navigating here may pass as router state. toastType defaults to Success, which is what
// a deliberate logout or account deletion is; a session that ended on its own should say Warning.
export interface WelcomeNavigationState {
    toast?: string;
    toastType?: AlertType;
}

@Component({
    selector: 'app-welcome-page',
    templateUrl: './welcome-page.component.html',
    styleUrls: ['./welcome-page.component.scss'],
    imports: [AlertModalComponent, TranslatePipe],
})
export class WelcomePageComponent {
    readonly title: string = 'INVASION';
    readonly languageOptions = Object.values(LanguageEnum);

    toastMessage: string | null;
    toastType: AlertType;

    constructor(
        private readonly router: Router,
        protected readonly languageService: LanguageService,
        authStateService: AuthStateService,
    ) {
        const navigationState = this.router.getCurrentNavigation()?.extras.state as WelcomeNavigationState | undefined;
        // Taken even when a navigation message wins, so a stale failure never surfaces on a later visit.
        const restoreFailure = authStateService.takeRestoreFailure();

        if (navigationState?.toast) {
            this.toastMessage = navigationState.toast;
            this.toastType = navigationState.toastType ?? AlertType.Success;
        } else {
            this.toastMessage = restoreFailure;
            this.toastType = AlertType.Warning;
        }
    }

    goToLogin(): void {
        this.router.navigate(['/login']);
    }

    goToSignup(): void {
        this.router.navigate(['/signup']);
    }

    selectLanguage(language: LanguageEnum): void {
        void this.languageService.setLanguage(language);
    }
}
