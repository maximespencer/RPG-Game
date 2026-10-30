import { GameType } from '@common/enums/game-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';

export interface ActionRequestContext {
  roomId: string,
  currPlayer: Player,
  tile: GameTile,
  board: GameBoard,
  isOnSpaceShip: boolean,
  gameMode: GameType,
  teams: TeamInfo[],
}
