import { GameBoard } from '../game-board.interface';
import { CombatPlayer } from './combat-player.interface';
import { CombatRoundReport } from './combat-round-report.interface';
import { Combat } from './combat.interface';

export interface StartCombatOptions {
    roomId: string;
    combatRoomId: string;
    attacker: CombatPlayer;
    defender: CombatPlayer;
    board: GameBoard;
    onCombatEnd: (combat: Combat, report?: CombatRoundReport) => void;
}
