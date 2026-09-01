import { provideHttpClient } from '@angular/common/http';
import { enableProdMode, enableProfiling } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { Routes, provideRouter, withHashLocation } from '@angular/router';
import { authGuard } from '@app/classes-and-functions/guards/auth.guard';
import { CharacterFormComponent } from '@app/components/character-form/character-form.component';
import { AdminPageComponent } from '@app/pages/admin-page/admin-page.component';
import { AppComponent } from '@app/pages/app/app.component';
import { CreationPageComponent } from '@app/pages/creation-page/creation-page.component';
import { EditionPageComponent } from '@app/pages/edition-page/edition-page.component';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { JoinGamePageComponent } from '@app/pages/join-game-page/join-game-page.component';
import { MainPageComponent } from '@app/pages/main-page/main-page.component';
import { StatsPageComponent } from '@app/pages/stats-page/stats-page.component';
import { WaitPageComponent } from '@app/pages/wait-page/wait-page.component';
import { environment } from './environments/environment';

if (environment.production) {
    enableProdMode();
}

const routes: Routes = [
    { path: '', redirectTo: '/home', pathMatch: 'full' },
    { path: 'home', component: MainPageComponent },
    { path: 'admin', component: AdminPageComponent },
    { path: 'creation', component: CreationPageComponent },
    { path: 'join', component: JoinGamePageComponent },
    { path: 'game/:roomId/:mapId', component: GamePageComponent },
    { path: 'edition/new', component: EditionPageComponent, canActivate: [authGuard] },
    { path: 'edition/:id', component: EditionPageComponent, canActivate: [authGuard] },
    { path: 'creation/form/:gameId/:maxPlayers', component: CharacterFormComponent, canActivate: [authGuard] },
    { path: 'join/form/:roomId/:maxPlayers', component: CharacterFormComponent },
    { path: 'wait/:roomId/:maxPlayers', component: WaitPageComponent, canActivate: [authGuard] },
    { path: 'stats/:roomId', component: StatsPageComponent },
    { path: '**', redirectTo: '/home' },
];

enableProfiling();
bootstrapApplication(AppComponent, {
    providers: [provideHttpClient(), provideRouter(routes, withHashLocation()), provideAnimations()],
});
