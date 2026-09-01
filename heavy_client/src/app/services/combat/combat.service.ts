import { Injectable } from '@angular/core';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { BehaviorSubject } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

/** Service to handle combat actions and interactions with the combat socket. */
@Injectable({
  providedIn: 'root'
})

export class CombatService {
  readonly combatStartedSubject = new BehaviorSubject<Combat | null>(null);
  combatState$ = this.combatStartedSubject.asObservable();
  constructor(
    private combatSocketService: CombatSocketService,
  ) {}

  /**
 * Updates the combat state 
 */
  updateCombatState(newCombatState: Combat | null): void {
    this.combatStartedSubject.next(structuredClone(newCombatState));
  }

  startCombat(roomId: string, myPlayer: Player, targetPlayer: Player, board: GameBoard) {
    const combatRoomId = uuidv4();

    const attacker: CombatPlayer = {
      player: myPlayer,
      isOnIce: false
    };

    const defender: CombatPlayer = {
      player: targetPlayer,
      isOnIce: false
    };

    this.combatSocketService.startCombat(roomId, combatRoomId, attacker, defender, board);
  }

  cannotStartCombat(currPlayer: Player, targetPlayer: Player, board: GameBoard): boolean {
    const currTile = board.tiles.find(
      tile => tile.position?.x === currPlayer.position?.x &&
        tile.position?.y === currPlayer.position?.y
    );
    const enemyTile = board.tiles.find(
      otherTile => otherTile.position?.x === targetPlayer.position?.x &&
        otherTile.position?.y === targetPlayer.position?.y
    );

    if (!currTile || !enemyTile) return false;

    const currTeleportationId = currTile?.teleportationData?.sharedId;
    const enemyTeleportationId = enemyTile?.teleportationData?.sharedId;

    return Boolean(currTeleportationId && enemyTeleportationId && currTeleportationId === enemyTeleportationId);
  }

  reset(): void {
    this.combatStartedSubject.next(null);
  }

}
