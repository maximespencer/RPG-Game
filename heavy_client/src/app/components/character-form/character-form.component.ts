import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { TrimOnPasteDirective } from '@app/directives/trim-on-paste/trim-on-paste.directive';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { AttributeComponent } from 'src/app/components/attribute/attribute.component';
import { AvatarSelectorComponent } from 'src/app/components/avatar-selector/avatar-selector.component';

@Component({
  selector: 'app-character-form',
  imports: [
    AvatarSelectorComponent,
    AttributeComponent,
    FormsModule,
    PageHeaderComponent,
    MatIconModule,
    AlertModalComponent,
    CommonModule,
    TrimOnPasteDirective,
  ],
  templateUrl: './character-form.component.html',
  styleUrls: ['./character-form.component.scss']
})

export class CharacterFormComponent implements OnInit {

  private mapId: string | null = null;
  private roomId: string | null = null;
  private readonly destroyRef = inject(DestroyRef);

  private submitClickCount = 0;

  errorMessage: string | null = null;
  gameLockedMessage: string | null = null;
  successMessage: string | null = null;
  nameError: string | null = null;
  mapDeletedMessage: string | null = null;
  protected alertType = AlertType;

  private isJoinMode: boolean = false;
  isLocked = false;
  isOrganizerLeft = false;

  avatars: Avatar[] = [];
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
    private readonly waitingRoomService: WaitingRoomSocketService
  ) {}

  ngOnInit(): void {
    this.initializeRoute();
    this.characterFormService.loadCharacter(this.mapId, this.character);
    this.initializeSockets();
  }

  selectAvatar(avatar: Avatar): void {
    this.character.avatarSelected = { ...avatar };
  }

  generateRandomCharacter(): void {
    this.characterFormService.generateRandomCharacter(this.avatars, this.character);
  }

  @HostListener('window:beforeunload', ['$event'])
  handleDeconnexion() {
    this.waitingRoomService.emitPlayerQuit(this.roomId);
  }

  @HostListener('window:popstate', ['$event'])
  handleBrowserBack() {
    this.waitingRoomService.emitPlayerQuit(this.roomId);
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

    if (this.isLocked) {
      this.successMessage = null;
      this.characterFormService.handleGameLocked(Messages.GameLocked, false, this);
      return;
    }

    const isAvatarTaken = this.isAvatarTaken(this.character);
    if (isAvatarTaken) return;

    this.submitClickCount++;
    this.characterFormService.submitCharacter(this.character, this.isJoinMode, this.roomId, this.mapId)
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
    this.characterFormService.deleteCharacter(this.character, this.mapId);
  }

  retry(): void {
    this.gameLockedMessage = null;
  }

  validateName(): void {
    if (!this.character.characterName) return;
    this.nameError = this.characterFormService.validateCharacterName(this.character.characterName);
  }

  private handleSuccess(): void {
    sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
    if (this.successMessage) {
      const maxPlayers = this.route.snapshot.paramMap.get('maxPlayers');
      this.router.navigate(['/wait', this.roomId, maxPlayers]);
    }
  }

  goBackToMaps(): void {
    this.gameLockedMessage = null;
    if (this.isJoinMode) {
      this.router.navigate(['/join']);
    } else {
      this.router.navigate(['/creation']);
    }
  }

  protected isAvatarTaken(character: Character): boolean {
    const isTaken = character.avatarSelected?.isTaken;

    if (isTaken) {
      this.errorMessage = 'Cet avatar est déjà choisi';
      this.character.avatarSelected = null;
      return true;
    }

    return false;
  }

  private initializeRoute(): void {
    this.mapId = this.route.snapshot.paramMap.get(SessionStorageKeys.GameId);
    this.roomId = this.route.snapshot.paramMap.get(SessionStorageKeys.RoomId);
    this.isJoinMode = !!this.roomId;
  }

  private initializeSockets(): void {
    this.characterFormSocket.initialize(this.roomId);
    this.avatars = this.characterFormService.setUpAvatars(this.isJoinMode, this.roomId);

    this.characterFormSocket.onAllEvents(
      (avatars) => this.avatars = this.characterFormService.updateAvatars(avatars, this.character),
      (msg) => this.characterFormService.handleGameLocked(msg, false, this),
      (msg) => this.characterFormService.handleGameLocked(msg, true, this),
      () => this.handleGameUnlocked(),
      (deletedMapId) => this.handleMapDeleted(deletedMapId)
    );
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
