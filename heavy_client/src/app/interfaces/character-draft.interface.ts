import { Character } from '@common/interfaces/character.interface';

// A character form left unsubmitted for the account page, restored on Back.
export interface CharacterDraft {
    character: Character;
    entryFee: number | null;
}
