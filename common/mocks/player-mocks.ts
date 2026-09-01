import { AttributeEnum } from '../enums/attribute.enum';
import { AvatarEnum } from '../enums/avatar.enum';
import { Player } from '../interfaces/player.interface';

export const mockPlayers: Player[] = [
  {
    character: {
      characterName: 'TestCharacter1',
      avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: false },
      bonusPlus2: AttributeEnum.Life,
      diceBonus: AttributeEnum.Attack,
    },
    isOrganizer: true,
    isActive: true,
    socketId: 'socket1',
    playerId: 'id1',
    nWins: 0,
    nLifePoints: 6,
  },
  {
    character: {
      characterName: 'TestCharacter2',
      avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: false },
      bonusPlus2: AttributeEnum.Life,
      diceBonus: AttributeEnum.Attack,
    },
    isOrganizer: false,
    isActive: true,
    socketId: 'socket2',
    playerId: '1d2',
    nWins: 0,
    nLifePoints: 6,
  },
  {
    character: {
      characterName: 'TestCharacter3',
      avatarSelected: { avatar: AvatarEnum.Avatar3, isTaken: false },
      bonusPlus2: AttributeEnum.Speed,
      diceBonus: AttributeEnum.Attack,
    },
    isOrganizer: false,
    isActive: true,
    socketId: 'socket3',
    playerId: 'id3',
    nWins: 0,
    nLifePoints: 4,
  }
];