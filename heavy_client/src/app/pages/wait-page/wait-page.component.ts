import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { PlayerCardComponent } from '@app/components/player-card/player-card.component';
import { VirtualPlayerFormComponent } from '@app/components/virtual-player-form/virtual-player-form.component';
import { ModalDirective } from '@app/directives/modal/modal.directive';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-wait-page',
    imports: [
        PageHeaderComponent,
        PlayerCardComponent,
        MatIconModule,
        AlertModalComponent,
        CommonModule,
        VirtualPlayerFormComponent,
        ModalDirective,
        TranslatePipe,
    ],
    templateUrl: './wait-page.component.html',
    styleUrls: ['./wait-page.component.scss'],
})
export class WaitPageComponent implements OnInit {
    // A translation key (see assets/i18n/*.json): rendered via AlertModalComponent's `translate` pipe.
    static readonly reloadMessage = 'wait.leftOnReload';

    players: Player[] = [];
    protected organizerSocketId: string | null = null;
    protected isCurrentOrganizer = false;
    protected kickingMessage: string | null = null;
    protected alertType = AlertType;

    protected isVirtualFormOpen = false;
    protected isDropInDropOut = false;

    private roomId: string | null = null;
    private nMaxPlayers: number = 0;
    private currentGameMode: GameType | null = null;
    private readonly destroyRef = inject(DestroyRef);
    // A reload is the app's first navigation. beforeunload has already taken the player out of the room
    // (and closed it, for an organizer), so there is no room left to show.
    private readonly isPageReload: boolean;

    constructor(
        private readonly route: ActivatedRoute,
        private readonly router: Router,
        private readonly waitingRoomService: WaitingRoomSocketService,
        private readonly gameCoordinator: GameCoordinatorService,
        private readonly joinGameSocketService: JoinGameSocketService,
    ) {
        // Read here: the current navigation is gone by the time ngOnInit runs.
        this.isPageReload = !this.router.getCurrentNavigation()?.previousNavigation;
    }

    ngOnInit(): void {
        if (this.isPageReload) {
            sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
            sessionStorage.removeItem(SessionStorageKeys.PlayerName);
            this.kickingMessage = WaitPageComponent.reloadMessage;
            return;
        }
        this.roomId = this.route.snapshot.paramMap.get(SessionStorageKeys.RoomId);
        this.nMaxPlayers = Number(this.route.snapshot.paramMap.get('maxPlayers'));
        this.organizerSocketId = sessionStorage.getItem(SessionStorageKeys.OrganiserSocketId);
        this.initializeSockets();
        // A full room drops out of the joinable list: keep the mode seen while it was listed.
        this.joinGameSocketService
            .getGameType(this.roomId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((mode) => {
                if (mode) this.currentGameMode = mode;
            });
    }

    @HostListener('window:beforeunload')
    handleDeconnexion() {
        this.quit();
    }

    @HostListener('window:popstate')
    handleBrowserBack() {
        this.quit();
    }

    removePlayer(targetPlayerId: string): void {
        this.waitingRoomService.emitKickPlayer(this.roomId, targetPlayerId);
    }

    protected startGame(): void {
        if (!this.isCurrentOrganizer || !this.roomId || this.disableStartButton()) return;
        this.waitingRoomService.emitStartGame(this.roomId);
    }

    quit(): void {
        sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
        this.waitingRoomService.emitPlayerQuit(this.roomId);
    }


    // Same rule as the server's canStartGame: the button is never clickable when the start would be refused.
    protected disableStartButton(): boolean {
        if (this.players.length < 2) return true;
        return this.currentGameMode === GameType.Ctf && this.players.length % 2 !== 0;
    }

    protected toggleDropInDropOut(enabled: boolean): void {
        this.waitingRoomService.emitSetDropInDropOut(this.roomId, enabled);
    }

    returnToHome(): void {
        this.kickingMessage = null;
        this.router.navigate(['/']);
    }

    initializeSockets(): void {
        if (!this.roomId) return;
        this.waitingRoomService.setupRoom(this.roomId, this.destroyRef, {
            onPlayers: this.handlePlayersUpdate.bind(this),
            onKicked: this.handleMessage.bind(this),
            onOrganizerLeft: this.handleMessage.bind(this),
            onGameInit: this.handleGameInit.bind(this),
            onDropInDropOut: (enabled) => (this.isDropInDropOut = enabled),
        });
    }

    protected get isRoomFull(): boolean {
        return this.players.length >= this.nMaxPlayers;
    }

    protected get nEmptySlots(): number[] {
        const emptyCount = this.nMaxPlayers - this.players.length;
        return Array(Math.max(0, emptyCount)).fill(0);
    }

    private handlePlayersUpdate(players: Player[]): void {
        this.players = players;
        const playerName = sessionStorage.getItem(SessionStorageKeys.PlayerName);
        this.isCurrentOrganizer = !!players[0] && players[0].character.characterName === playerName;
    }

    private handleMessage(msg: string): void {
        this.kickingMessage = msg;
    }

    private handleGameInit(game: Game): void {
        this.gameCoordinator.initGame(game);
        // The server emits NextTurnCountdown immediately after gameInitialization.
        // Listen before routing so the first player is known when StartTurn arrives.
        this.gameCoordinator.initEventListeners();
        this.router.navigate(['/game', game.roomId, game.mapId]);
    }

    protected isMyPlayer(player: Player): boolean {
        return player.playerId === this.gameCoordinator.myPlayer.playerId;
    }

    protected handleAddVirtualPlayer(profile: ProfileType) {
        if (!this.roomId) return;
        this.waitingRoomService.emitAddBot(this.roomId, { profile });
        this.closeVirtualPlayerForm();
    }

    protected openVirtualPlayerForm() {
        if (this.isRoomFull) return;
        this.isVirtualFormOpen = true;
    }

    protected closeVirtualPlayerForm() {
        this.isVirtualFormOpen = false;
    }
}
