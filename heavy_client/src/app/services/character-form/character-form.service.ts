import { Injectable } from '@angular/core';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { CharacterDraft } from '@app/interfaces/character-draft.interface';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { SessionStorageService } from '@app/services/session-storage/session-storage.service';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Character } from '@common/interfaces/character.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { catchError, Observable, of, tap, throwError } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

@Injectable({
    providedIn: 'root',
})
export class CharacterFormService {
    private isCreatingGame = false;
    private gameAccess = GameAccess.Public;
    private entryFee = 0;
    private readonly avatars: Avatar[] = Object.values(AvatarEnum).map((avatar) => ({
        avatar,
        isTaken: false,
    }));

    constructor(
        private readonly sessionStorageService: SessionStorageService,
        private characterFormSocket: CharacterFormSocketService,
        private attributeService: AttributeService,
        private readonly gameCoordinator: GameCoordinatorService,
        private readonly authState: AuthStateService,
    ) {}

    generateRandomCharacter(availableAvatars: Avatar[], character: Character) {
        const avatarsSource = (availableAvatars && availableAvatars.length > 0 ? availableAvatars : this.avatars).filter((avatar) => !avatar.isTaken);
        character.avatarSelected = this.getRandom(avatarsSource);
        character.bonusPlus2 = this.getRandom([AttributeEnum.Life, AttributeEnum.Speed]);
        character.diceBonus = this.getRandom([AttributeEnum.Attack, AttributeEnum.Defense]);
    }

    // A player plays under its account's username (3.5.1.9): there is no name to fill in.
    get username(): string {
        return this.authState.currentUser$.value?.username ?? '';
    }

    // The account's equipped username color (a name-color item id), shown next to the username.
    get nameColor(): string | null {
        return this.authState.currentUser$.value?.nameColor ?? null;
    }
    setGameAccess(access: GameAccess): void {
        this.gameAccess = access;
    }

    // What every player, the organizer included, pays to enter the game being created.
    setEntryFee(entryFee: number): void {
        this.entryFee = entryFee;
    }

    validate(character: Character): CharacterFormMessages | null {
        if (!character.diceBonus || !character.bonusPlus2) return CharacterFormMessages.AttributesRequired;
        if (!character.avatarSelected) return CharacterFormMessages.AvatarRequired;
        return null;
    }

    saveDraft(id: string | null, draft: CharacterDraft): void {
        if (id) this.sessionStorageService.saveToStorage(`savedCharacter_${id}`, draft);
    }

    // One round trip only: a draft left behind would come back on the next visit to the same game.
    takeDraft(id: string | null): CharacterDraft | null {
        if (!id) return null;
        const draft = this.sessionStorageService.getFromStorage<CharacterDraft>(`savedCharacter_${id}`);
        this.sessionStorageService.deleteFromStorage(`savedCharacter_${id}`);
        return draft;
    }

    deleteCharacter(character: Character, id: string | null) {
        character.bonusPlus2 = undefined;
        character.diceBonus = undefined;
        character.avatarSelected = null;
        character.characterName = null;
        if (id) this.sessionStorageService.deleteFromStorage(`savedCharacter_${id}`);
    }

    submitCharacter(
        character: Character,
        isJoinMode: boolean,
        roomId: string | null,
        mapId: string | null,
        isDropIn: boolean = false,
    ): Observable<Game | null> {
        if (this.isCreatingGame) {
            return throwError(() => new Error(CharacterFormMessages.CreationInProgress));
        }
        const error = this.validate(character);
        if (error) return throwError(() => new Error(error));

        const player = this.createPlayer(character, !isJoinMode);
        this.gameCoordinator.initializeMyPlayer(player);
        if (isJoinMode && isDropIn) {
            this.characterFormSocket.emitDropIn(roomId, player);
            return of(null);
        }
        if (isJoinMode) {
            return this.characterFormSocket.joinGame(roomId, player);
        }
        this.isCreatingGame = true;
        return this.createGameAndSyncName(mapId, player, character).pipe(
            tap(() => {
                this.isCreatingGame = false;
            }),
            catchError((err) => {
                this.isCreatingGame = false;
                return throwError(() => err);
            }),
        );
    }

    setUpAvatars(isJoinMode: boolean, roomId: string | null) {
        if (isJoinMode && roomId) {
            this.characterFormSocket.emitAvatars(roomId);
            return [];
        }
        return Object.values(AvatarEnum).map((avatar) => ({
            avatar,
            isTaken: false,
        }));
    }

    handleGameLocked(
        message: string | null,
        isOrganizerLeft: boolean,
        state: {
            gameLockedMessage: string | null;
            isLocked: boolean;
            isOrganizerLeft: boolean;
            successMessage: string | null;
        },
    ): void {
        state.gameLockedMessage = message;
        state.isLocked = true;
        state.isOrganizerLeft = isOrganizerLeft;
        state.successMessage = null;
    }

    updateAvatars(availableAvatars: Avatar[], character: Character): Avatar[] {
        const avatars = availableAvatars ?? [];
        const selected = character.avatarSelected;
        if (selected) {
            const match = avatars.find((a) => a.avatar === selected.avatar);
            if (match) character.avatarSelected = { ...match };
        }
        return avatars;
    }

    private getRandom<T>(arr: T[]): T {
        return arr[Math.floor(Math.random() * arr.length)];
    }

    private createPlayer(character: Character, isOrganizer: boolean): Player {
        // The server sets the same name from the account; sending it keeps this client's copy consistent.
        character.characterName = this.username;
        sessionStorage.setItem(SessionStorageKeys.PlayerName, character.characterName);
        const nLifePoints = this.attributeService.getLifeAttribute(character.bonusPlus2);
        return {
            socketId: '',
            isOrganizer,
            isActive: true,
            character,
            playerId: uuidv4(),
            nLifePoints,
            nWins: 0,
        };
    }

    private createGameAndSyncName(mapId: string | null, player: Player, character: Character): Observable<Game> {
        return this.characterFormSocket.createGame(mapId, player, this.gameAccess, this.entryFee).pipe(
            tap((game) => {
                const updatedPlayer = game.players.find(
                    (updatePlayer) =>
                        updatePlayer.socketId === '' ||
                        (character.characterName && updatePlayer.character.characterName?.startsWith(character.characterName)),
                );

                if (updatedPlayer?.character.characterName) {
                    sessionStorage.setItem(SessionStorageKeys.PlayerName, updatedPlayer.character.characterName);
                }
            }),
        );
    }
}
