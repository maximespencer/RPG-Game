import { DIRECTIONS } from '@common/constants/directions.consts';
import { MoveType } from '@common/enums/move-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { Vec2 } from '@common/interfaces/vec2';

export interface PlayerMoveContext {
    currPosition: Vec2,
    direction: typeof DIRECTIONS[keyof typeof DIRECTIONS],
    accessibleTiles: GameTile[],
    roomId: string,
    tiles: GameTile[],
    moveType: MoveType,
}

