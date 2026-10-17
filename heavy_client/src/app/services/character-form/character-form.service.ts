import { Injectable } from '@angular/core';
import { CHARACTER_NAME_MAX_LENGTH, CHARACTER_NAME_MIN_LENGTH, CHARACTER_NAMES } from '@app/consts/character-consts';
import { CharacterFormMessages } from '@app/enums/character-form.messages.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { SessionStorageService } from '@app/services/session-storage/session-storage.service';
import { CharacterFormSocketService } from '@app/services/character-form-socket/character-form-socket.service';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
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
    private readonly avatars: Avatar[] = Object.values(AvatarEnum).map((avatar) => ({
        avatar,
        isTaken: false,
    }));

    constructor(
        private readonly sessionStorageService: SessionStorageService,
        private characterFormSocket: CharacterFormSocketService,
        private attributeService: AttributeService,
        private readonly gameCoordinator: GameCoordinatorService,
    ) {}

    generateRandomCharacter(availableAvatars: Avatar[], character: Character) {
        const avatarsSource = (availableAvatars && availableAvatars.length > 0 ? availableAvatars : this.avatars).filter((avatar) => !avatar.isTaken);
        character.avatarSelected = this.getRandom(avatarsSource);
        character.characterName = this.getRandom(CHARACTER_NAMES);
        character.bonusPlus2 = this.getRandom([AttributeEnum.Life, AttributeEnum.Speed]);
        character.diceBonus = this.getRandom([AttributeEnum.Attack, AttributeEnum.Defense]);
    }

    validateCharacterName(name: string): CharacterFormMessages | null {
        if (!name) return CharacterFormMessages.NameRequired;

        const trimmed = name.trim();

        if (!trimmed) return CharacterFormMessages.NameRequired;

        if (/^\s|\s$/.test(name)) return CharacterFormMessages.NameInvalidChars;

        if (/\s{2,}/.test(trimmed)) return CharacterFormMessages.NameInvalidChars;

        const normalized = trimmed.replace(/\s+/g, '').toLowerCase();

        if (normalized === 'null' || normalized === 'undefined') return CharacterFormMessages.NameInvalidKeyword;

        if (normalized.length < CHARACTER_NAME_MIN_LENGTH) return CharacterFormMessages.NameTooShort;

        if (normalized.length >= CHARACTER_NAME_MAX_LENGTH) return CharacterFormMessages.NameTooLong;

        if (!/^[a-zA-Z0-9 ]+$/.test(trimmed)) return CharacterFormMessages.NameInvalidChars;

        if (/^\d+$/.test(normalized)) return CharacterFormMessages.NameOnlyNumbers;

        return null;
    }

    validate(character: Character): CharacterFormMessages | null {
        const nameError = this.validateCharacterName(character.characterName ?? '');
        if (nameError) return nameError;
        if (!character.diceBonus || !character.bonusPlus2) return CharacterFormMessages.AttributesRequired;
        if (!character.avatarSelected) return CharacterFormMessages.AvatarRequired;
        return null;
    }

    loadCharacter(id: string | null, character: Character): void {
        if (!id) return;
        const saved = this.sessionStorageService.getFromStorage(`savedCharacter_${id}`);
        if (saved) Object.assign(character, saved);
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
            this.characterFormSocket.emitJoinGame(roomId, player);
            return of(null);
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
        sessionStorage.setItem(SessionStorageKeys.PlayerName, character.characterName || '');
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
        return this.characterFormSocket.createGame(mapId, player).pipe(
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
