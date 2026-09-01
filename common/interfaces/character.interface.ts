import { BonusPlus2, DiceBonus } from '../enums/attribute.enum'
import { Avatar } from './avatar.interface'

export interface Character {
  characterName: string | null,
  avatarSelected: Avatar|null,
  bonusPlus2: BonusPlus2,
  diceBonus: DiceBonus
}

