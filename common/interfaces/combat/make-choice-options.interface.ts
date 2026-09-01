import { CombatChoice } from '../../enums/combat-choice.enum';
import { CombatRoundReport } from './combat-round-report.interface';
import { Combat } from './combat.interface';

export interface MakeChoiceOptions {
    combatRoomId: string;
    playerName: string;
    choice: CombatChoice;
    onCombatEnd: (combat: Combat, report?: CombatRoundReport) => void;
}
