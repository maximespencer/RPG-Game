import { AttributeEnum } from '../enums/attribute.enum';
import { AvatarEnum } from '../enums/avatar.enum';
import { Character } from '../interfaces/character.interface';

export const MOCK_CHARACTERS = {
    character1: {
        characterName: 'a',
        avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
    } as Character,
    character2: {
        characterName: 'b',
        avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: false },
        bonusPlus2: AttributeEnum.Speed,
        diceBonus: AttributeEnum.Attack,
    } as Character,
    character3: {
        characterName: 'c',
        avatarSelected: { avatar: AvatarEnum.Avatar3, isTaken: false },
        bonusPlus2: AttributeEnum.Life,
        diceBonus: AttributeEnum.Attack,
    } as Character,
};