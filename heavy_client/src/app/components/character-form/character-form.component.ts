import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, NavigationStart, Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { CharacterFormSocketService, refusalMessage } from '@app/services/character-form-socket/character-form-socket.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { DropInAccepted } from '@common/interfaces/drop-in-accepted.interface';
import { Game } from '@common/interfaces/game.interface';
import { AttributeComponent } from 'src/app/components/attribute/attribute.component';
import { AvatarSelectorComponent } from 'src/app/components/avatar-selector/avatar-selector.component';
import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { TranslatePipe } from '@ngx-translate/core';

const QUIT_BUTTON = { label: 'character.quit', action: 'quit' };
const GAME_LOCKED_BUTTONS = [{ label: 'common.retry', action: 'retry' }, QUIT_BUTTON];
const ORGANIZER_LEFT_BUTTONS = [QUIT_BUTTON];

@Component({
    selector: 'app-character-form',
    imports: [
        AvatarSelectorComponent,
        AttributeComponent,
        PageHeaderComponent,
        MatIconModule,
        AlertModalComponent,
        CommonModule,
        FormsModule,
        TranslatePipe,
        NameColorPipe,
    ],
    templateUrl: './character-form.component.html',
    styleUrls: ['./character-form.component.scss'],
})
export class CharacterFormComponent implements OnInit {
    private mapId: string | null = null;
    private roomId: string | null = null;
    private access = GameAccess.Public;
    private readonly destroyRef = inject(DestroyRef);
    private readonly gameCoordinator = inject(GameCoordinatorService);
    private readonly walletStore = inject(WalletStoreService);

    private submitClickCount = 0;

    errorMessage: string | null = null;
    gameLockedMessage: string | null = null;
    successMessage: string | null = null;
    mapDeletedMessage: string | null = null;
    protected alertType = AlertType;

    private isJoinMode: boolean = false;
    // Joining a game already running: the server seats the player in it, no waiting room.
    private isDropIn: boolean = false;
    isLocked = false;
    isOrganizerLeft = false;

    avatars: Avatar[] = [];
    // Set by the organizer when creating the game; every player, the organizer included, pays it.
    entryFee: number | null = 0;
    // Where the unsubmitted form is kept while the account page is open: one per game.
    private draftId: string | null = null;
    character: Character = {
        characterName: null,
        avatarSelected: null,
        bonusPlus2: undefined,
        diceBonus: undefined,
    };

    constructor(
        private readonly characterFormService: CharacterFormService,
        private readonly route: ActivatedRoute,
        private readonly router: Router,
        private readonly characterFormSocket: CharacterFormSocketService,
        private readonly waitingRoomService: WaitingRoomSocketService,
    ) {}

    ngOnInit(): void {
        this.initializeRoute();
        this.restoreDraft();
        this.saveDraftWhenOpeningAccount();
        this.initializeSockets();
    }

    selectAvatar(avatar: Avatar): void {
        this.character.avatarSelected = { ...avatar };
    }

    generateRandomCharacter(): void {
        this.characterFormService.generateRandomCharacter(this.selectableAvatars, this.character);
    }

    // The boutique's exclusive avatars only show up for the accounts that bought them.
    get selectableAvatars(): Avatar[] {
        return (this.avatars ?? []).filter((avatar) => this.walletStore.canUseAvatar(avatar.avatar));
    }

    get username(): string {
        return this.characterFormService.username;
    }

    get nameColor(): string | null {
        return this.characterFormService.nameColor;
    }

    get isCreating(): boolean {
        return !this.isJoinMode;
    }

    // The organizer pays the price too, so it cannot go above their own balance.
    get maxEntryFee(): number {
        return this.walletStore.balance() ?? 0;
    }

    get entryFeeError(): string | null {
        if (!this.isCreating) return null;
        const entryFee = this.entryFee ?? 0;
        if (!Number.isInteger(entryFee) || entryFee < 0) return CharacterFormMessages.EntryFeeInvalid;
        if (entryFee > this.maxEntryFee) return CharacterFormMessages.EntryFeeTooHigh;
        return null;
    }

    // What still keeps Enregistrer disabled, shown next to it.
    get missingField(): string | null {
        const { bonusPlus2, diceBonus, avatarSelected } = this.character;
        if (!bonusPlus2 || !diceBonus) return CharacterFormMessages.AttributesRequired;
        if (!avatarSelected) return CharacterFormMessages.AvatarRequired;
        if (avatarSelected.isTaken) return CharacterFormMessages.AvatarTaken;
        return this.entryFeeError;
    }

    get canSubmit(): boolean {
        return !this.missingField;
    }

    @HostListener('window:beforeunload', ['$event'])
    handleDeconnexion() {
        this.waitingRoomService.emitPlayerQuit(this.roomId);
    }

    @HostListener('window:popstate', ['$event'])
    handleBrowserBack() {
        this.waitingRoomService.emitPlayerQuit(this.roomId);
    }

    // A cancelled game can't be retried: the only way out is back to the list.
    get gameLockedButtons(): { label: string; action: string }[] {
        return this.isOrganizerLeft ? ORGANIZER_LEFT_BUTTONS : GAME_LOCKED_BUTTONS;
    }

    protected handleGameLockedAction(action: string) {
        if (action === 'retry') this.retry();
        else if (action === 'quit') this.goBackToMaps();
    }

    submit(): void {
        if (this.submitClickCount > 0) {
            this.successMessage = null;
            return;
        }

        if (!this.canSubmit) return;

        if (this.isLocked) {
            this.successMessage = null;
            this.characterFormService.handleGameLocked(Messages.GameLocked, false, this);
            return;
        }

        this.submitClickCount++;
        if (this.isCreating) this.characterFormService.setEntryFee(this.entryFee ?? 0);
        this.characterFormService
            .submitCharacter(this.character, this.isJoinMode, this.roomId, this.mapId, this.isDropIn)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (game: Game | null) => {
                    if (game) this.roomId = game.roomId;
                    this.successMessage = CharacterFormMessages.SavingSucess;

                    this.handleSuccess();
                },
                error: (err) => {
                    this.errorMessage = err.message;
                    this.submitClickCount = 0;
                },
            });
    }

    deleteCharacter(): void {
        this.errorMessage = null;
        this.successMessage = null;
        this.characterFormService.deleteCharacter(this.character, this.draftId);
    }

    retry(): void {
        this.gameLockedMessage = null;
        // A refused drop-in did not seat anyone: the same character can be sent again.
        if (this.isDropIn) this.submitClickCount = 0;
    }

    private handleSuccess(): void {
        sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
        // Navigation waits for the server to seat the player (handleDropInAccepted).
        if (this.isDropIn) return;
        if (this.successMessage) {
            const maxPlayers = this.route.snapshot.paramMap.get('maxPlayers');
            this.router.navigate(['/wait', this.roomId, maxPlayers]);
        }
    }

    get backPath(): string {
        return this.isJoinMode ? '/join' : '/creation';
    }

    goBackToMaps(): void {
        this.gameLockedMessage = null;
        this.router.navigate([this.backPath]);
    }

    private initializeRoute(): void {
        this.mapId = this.route.snapshot.paramMap.get(SessionStorageKeys.GameId);
        this.roomId = this.route.snapshot.paramMap.get(SessionStorageKeys.RoomId);
        this.isJoinMode = !!this.roomId;
        this.isDropIn = this.isJoinMode && this.route.snapshot.queryParamMap.get('inProgress') === 'true';
        const requestedAccess = this.route.snapshot.queryParamMap.get('access');
        this.access = requestedAccess === GameAccess.FriendsOnly ? GameAccess.FriendsOnly : GameAccess.Public;
        this.characterFormService.setGameAccess(this.access);
    }

    // Like the light client, where the form stays open under the account page: Back finds it as it was left.
    private restoreDraft(): void {
        this.draftId = this.roomId ?? this.mapId;
        const draft = this.characterFormService.takeDraft(this.draftId);
        if (!draft) return;
        Object.assign(this.character, draft.character);
        this.entryFee = draft.entryFee;
    }

    private saveDraftWhenOpeningAccount(): void {
        this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
            if (event instanceof NavigationStart && event.url.startsWith('/account')) {
                this.characterFormService.saveDraft(this.draftId, { character: this.character, entryFee: this.entryFee });
            }
        });
    }

    private initializeSockets(): void {
        this.characterFormSocket.initialize(this.roomId);
        this.avatars = this.characterFormService.setUpAvatars(this.isJoinMode, this.roomId);

        this.characterFormSocket.onAllEvents(this.destroyRef, {
            onAvatars: (avatars) => (this.avatars = this.characterFormService.updateAvatars(avatars, this.character)),
            onGameLocked: (msg) => this.characterFormService.handleGameLocked(msg, false, this),
            onOrganizerQuit: (msg) => this.characterFormService.handleGameLocked(msg, true, this),
            onGameUnlocked: () => this.handleGameUnlocked(),
            onMapDeleted: (deletedMapId) => this.handleMapDeleted(deletedMapId),
        });

        if (!this.isDropIn) return;
        this.characterFormSocket
            .onDropInAccepted()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((accepted) => this.handleDropInAccepted(accepted));
        this.characterFormSocket
            .onError()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((error) => this.handleDropInRefused(refusalMessage(error)));
    }

    private handleDropInAccepted(accepted: DropInAccepted): void {
        this.gameCoordinator.enterGameInProgress(accepted);
        this.router.navigate(['/game', accepted.game.roomId, accepted.game.mapId]);
    }

    private handleDropInRefused(message: string): void {
        this.successMessage = null;
        this.errorMessage = message;
        this.submitClickCount = 0;
    }

    private handleMapDeleted(deletedMapId: string): void {
        if (this.mapId === deletedMapId) {
            this.isLocked = true;
            this.mapDeletedMessage = AlertMessage.MapDeleted;
            this.successMessage = null;
        }
    }

    private handleGameUnlocked(): void {
        this.isLocked = false;
    }
}
