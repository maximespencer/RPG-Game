import { Player } from './player.interface';

export interface SanctuaryData {
    active: boolean;
    activeRounds: number;
    player: Player;
    combatBonus?: number,
}