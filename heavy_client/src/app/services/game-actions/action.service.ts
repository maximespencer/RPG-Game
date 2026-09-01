import { Injectable } from '@angular/core';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { CombatService } from '@app/services/combat/combat.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { getTeamOfPlayer } from '@app/utils/team.utils';
import { GameType } from '@common/enums/game-type.enum';
import { MoveType } from '@common/enums/move-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';

@Injectable({
  providedIn: 'root'
})
export class ActionService {

  isWaitingForResponse: boolean = false;
  isSanctuaryAction: boolean = false;
  sanctuaryType: ObjectType;
  isFlagTransferAttempt = false;
  sanctuaryId: string;

  constructor(
    private tileService: TileService,
    private actionSocketService: ActionSocketService,
    private combatService: CombatService,

  ) {}

  hasHandledActionRequest(context: ActionRequestContext): boolean {

    if (!this.isValidNeighbor(context)) return false;

    if (this.handleActionOnPlayer(context)) return true;
    if (this.handleUnboardSpaceship(context)) return true;
    if (this.handleDoor(context)) return true;
    if (this.handleBoardSpaceship(context)) return true;
    if (this.handleSanctuary(context)) return true;

    return false;
  }
  reset() {
    this.isWaitingForResponse = false;
    this.isSanctuaryAction = false;
    this.isFlagTransferAttempt = false;
    this.sanctuaryId = '';
  }

  private isValidNeighbor(context: ActionRequestContext): boolean {
    const { currPlayer, tile, board } = context;
    if (!currPlayer.position) return false;
    if (this.tileService.hasSanctuary(tile)) {
      return this.tileService.isSanctuaryNeighborTransitive(tile, currPlayer.position, board);
    }

    return this.tileService.isTileNeighbor(currPlayer.position, tile.position);
  }

  private handleActionOnPlayer(context: ActionRequestContext): boolean {
    const { tile, currPlayer, board, roomId, gameMode, teams } = context;
    const targetPlayer = tile.player;

    if (!targetPlayer) return false;

    if (gameMode === GameType.Ctf) {
      const targetTeam = getTeamOfPlayer(teams, targetPlayer.character.characterName);
      const currentTeam = getTeamOfPlayer(teams, currPlayer.character.characterName);
      if (!currPlayer.character.characterName || !targetPlayer.character.characterName) return false;
      const someoneHasFlag = currPlayer.hasFlag || targetPlayer.hasFlag;
      if (targetTeam === currentTeam && !someoneHasFlag) {

        this.isFlagTransferAttempt = true;
      }

      if (targetTeam === currentTeam) {
        this.actionSocketService.sendFlagTransferRequest(
          roomId,
          currPlayer.character.characterName,
          targetPlayer.character.characterName,
        );

        this.isWaitingForResponse = true;
        return true;
      }
    }

    if (this.combatService.cannotStartCombat(currPlayer, targetPlayer, board)) {
      return false;
    }

    this.combatService.startCombat(roomId, currPlayer, targetPlayer, board);
    return true;
  }

  private handleUnboardSpaceship(context: ActionRequestContext): boolean {
    const { isOnSpaceShip, tile, roomId } = context;

    if (!isOnSpaceShip) return false;
    if (!this.isActionableIfOnSpaceShip(tile)) return false;

    this.actionSocketService.sendUnBoardSpaceship(roomId, tile.position, MoveType.UnboardSpaceship);
    return true;
  }
  hasUsedSameTypeSanctuary(sanctuaryStates: Record<string, {
    active: boolean;
    activeRounds: number;
    player: Player;
  }>,
    player: Player,
    board: GameBoard,
    sanctuaryType: ObjectType): boolean {
    for (const sanctuaryId of Object.keys(sanctuaryStates)) {
      if (sanctuaryStates[sanctuaryId].player.playerId === player.playerId) {
        if (board.tiles.some(tile =>
          tile.items.some(item => item.sanctuaryId === sanctuaryId && item.type === sanctuaryType)
        )) {
          return true; // found one, return immediately
        }
      }
    }
    return false;
  }
  handleSanctuary(context: ActionRequestContext): boolean {
    const { tile } = context;
    const sanctuaryItem = tile.items.find(item => !!item.sanctuaryId);
    if (this.tileService.hasSanctuary(tile) && sanctuaryItem) {
      this.isSanctuaryAction = true;
      this.sanctuaryType = sanctuaryItem.type;
      return true;
    }
    return false;
  }

  private handleDoor(context: ActionRequestContext): boolean {
    const { tile, roomId } = context;

    if (!this.tileService.isDoorTile(tile.type)) return false;

    this.actionSocketService.sendToggleDoor(tile.position, roomId, tile.type);
    return true;
  }

  private handleBoardSpaceship(context: ActionRequestContext): boolean {
    const { tile, roomId, isOnSpaceShip } = context;

    if (isOnSpaceShip) return false;
    if (!this.tileService.hasSpaceShip(tile)) return false;

    this.actionSocketService.sendBoardSpaceship(roomId, tile.position, MoveType.BoardedSpaceship);
    return true;
  }

  /**
   * Checks if any actionable tile is nearby
   */

  hasActionableNeighbor(board: GameBoard, position: Vec2, isOnSpaceShip: boolean): boolean {
    const neighborTiles = this.tileService.findNeighboringTiles(position, board);
    if (isOnSpaceShip) {
      return neighborTiles.some((tile) => this.isActionableIfOnSpaceShip(tile));
    }
    return !!neighborTiles.find(tile => this.isTileActionable(tile) === true || this.tileService.hasSanctuary(tile));
  }

  /**
   * Checks if a tile might lead to an action
   */

  private isTileActionable(tile: GameTile): boolean {
    return (this.tileService.isDoorTile(tile.type) || !!tile.player || this.tileService.hasSpaceShip(tile));
  }

  /**
 * Returns true if a tile is actionable when the player is on a spaceship.
 * allows moon, teleportation, openeddoor, ice and sky
 */
  private isActionableIfOnSpaceShip(tile: GameTile): boolean {
    if (!tile) return false;
    if (this.tileService.hasSanctuary(tile)) return false;
    const allowedTypes = [
      TileType.Moon,
      TileType.Teleportation,
      TileType.OpenedDoor,
      TileType.Ice,
      TileType.Sky];
    const isCorrectType = allowedTypes.includes(tile.type);
    const hasNoPlayer = !tile.player;
    const hasNospaceship = !this.tileService.hasSpaceShip(tile);

    return isCorrectType && hasNoPlayer && hasNospaceship;
  }

}
