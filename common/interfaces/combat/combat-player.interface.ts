import { CombatChoice } from '../../enums/combat-choice.enum';
import { Player } from '../player.interface';

export interface CombatPlayer {
    player: Player,
    isOnIce: boolean,
    attackScore?: number,
    defenseScore?: number,
    choice?: CombatChoice
}