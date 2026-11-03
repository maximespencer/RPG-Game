import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { LanguageEnum } from '@common/enums/language.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { enableProdMode, enableProfiling } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { authGuard } from '@app/classes-and-functions/guards/auth.guard';
import { guestOnlyGuard } from '@app/classes-and-functions/guards/guest-only.guard';
import { sessionGuard } from '@app/classes-and-functions/guards/session.guard';
import { authTokenInterceptor } from '@app/classes-and-functions/interceptors/auth-token.interceptor';
import { CharacterFormComponent } from '@app/components/character-form/character-form.component';
import { AccountPageComponent } from '@app/pages/account-page/account-page.component';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AppComponent } from '@app/pages/app/app.component';
import { BoutiquePageComponent } from '@app/pages/boutique-page/boutique-page.component';
import { ChatWindowComponent } from '@app/pages/chat-window/chat-window.component';
import { CreationPageComponent } from '@app/pages/creation-page/creation-page.component';
import { EditionPageComponent } from '@app/pages/edition-page/edition-page.component';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { ForgotPasswordPageComponent } from '@app/pages/forgot-password-page/forgot-password-page.component';
import { FriendsPageComponent } from '@app/pages/friends-page/friends-page.component';
import { JoinGamePageComponent } from '@app/pages/join-game-page/join-game-page.component';
import { LoginPageComponent } from '@app/pages/login-page/login-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { SignupPageComponent } from '@app/pages/signup-page/signup-page.component';
import { StatsPageComponent } from '@app/pages/stats-page/stats-page.component';
import { WaitPageComponent } from '@app/pages/wait-page/wait-page.component';
import { WelcomePageComponent } from '@app/pages/welcome-page/welcome-page.component';
import { environment } from './environments/environment';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: '', redirectTo: '/welcome', pathMatch: 'full' },
    { path: 'welcome', component: WelcomePageComponent, canActivate: [guestOnlyGuard] },
    { path: 'signup', component: SignupPageComponent, canActivate: [guestOnlyGuard] },
    { path: 'login', component: LoginPageComponent, canActivate: [guestOnlyGuard] },
    { path: 'forgot-password', component: ForgotPasswordPageComponent, canActivate: [guestOnlyGuard] },
    { path: 'account', component: AccountPageComponent, canActivate: [sessionGuard] },
    { path: 'home', component: MainPageComponent, canActivate: [sessionGuard] },
    { path: 'friends', component: FriendsPageComponent, canActivate: [sessionGuard] },
    { path: 'boutique', component: BoutiquePageComponent, canActivate: [sessionGuard] },
    { path: 'admin', component: AdminPageComponent, canActivate: [sessionGuard] },
    { path: 'creation', component: CreationPageComponent, canActivate: [sessionGuard] },
    { path: 'join', component: JoinGamePageComponent, canActivate: [sessionGuard] },
    { path: 'game/:roomId/:mapId', component: GamePageComponent, canActivate: [sessionGuard] },
    { path: 'edition/new', component: EditionPageComponent, canActivate: [sessionGuard, authGuard] },
    { path: 'edition/:id', component: EditionPageComponent, canActivate: [sessionGuard, authGuard] },
    { path: 'creation/form/:gameId/:maxPlayers', component: CharacterFormComponent, canActivate: [sessionGuard, authGuard] },
    { path: 'join/form/:roomId/:maxPlayers', component: CharacterFormComponent, canActivate: [sessionGuard] },
    { path: 'wait/:roomId/:maxPlayers', component: WaitPageComponent, canActivate: [sessionGuard, authGuard] },
    { path: 'stats/:roomId', component: StatsPageComponent, canActivate: [sessionGuard] },
    { path: '**', redirectTo: '/welcome' },
];

enableProfiling();
// Both renderers load only local translation assets. Only the main renderer boots auth/router/socket owners.
const translationProviders = [
    provideHttpClient(withInterceptors([authTokenInterceptor])),
    provideTranslateService({
        fallbackLang: LanguageEnum.French,
        lang: LanguageEnum.French,
        loader: provideTranslateHttpLoader({ prefix: 'assets/i18n/', suffix: '.json' }),
    }),
];
// The preload, not a user-editable route/query parameter, selects the isolated chat renderer.
if (window.chatWindowAPI?.role === 'detached') {
    bootstrapApplication(ChatWindowComponent, { providers: translationProviders });
} else {
    bootstrapApplication(AppComponent, {
        providers: [...translationProviders, provideRouter(routes, withHashLocation()), provideAnimations()],
    });
}
