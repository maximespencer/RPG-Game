import { Player } from "../player.interface";
import { CombatPlayer } from "./combat-player.interface";

export interface Combat {
    roomId: string,
    combatRoomId: string,
    attacker: CombatPlayer,
    defender: CombatPlayer,
    isFinished: boolean,
    winner?: Player | null
}