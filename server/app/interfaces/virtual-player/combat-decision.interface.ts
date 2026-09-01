import { VirtualPlayerDecisionType } from '@app/enums/virtual-player-decision-type.enum';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';

export interface CombatDecision {
    type: VirtualPlayerDecisionType.StartCombat;
    attacker: VirtualPlayer;
    defender: Player;
}