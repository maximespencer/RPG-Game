import { AttributeEnum } from '@common/enums/attribute.enum';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { Character } from '@common/interfaces/character.interface';

export const MOCK_CHARACTERS = {
        character1: {
                characterName: 'a',
                avatarSelected: { avatar: AvatarEnum.Avatar1 },
                bonusPlus2: AttributeEnum.Life,
                diceBonus: AttributeEnum.Attack,
        } as Character,
        character2: {
                characterName: 'b',
                avatarSelected: { avatar: AvatarEnum.Avatar2 },
                bonusPlus2: AttributeEnum.Speed,
                diceBonus: AttributeEnum.Attack,
        } as Character,
        character3: {
                characterName: 'c',
                avatarSelected: { avatar: AvatarEnum.Avatar3 },
                bonusPlus2: AttributeEnum.Life,
                diceBonus: AttributeEnum.Attack,
        } as Character,

        character4: {
                characterName: 'd',
                avatarSelected: { avatar: AvatarEnum.Avatar4 },
                bonusPlus2: AttributeEnum.Life,
                diceBonus: AttributeEnum.Attack,
        } as Character,
};