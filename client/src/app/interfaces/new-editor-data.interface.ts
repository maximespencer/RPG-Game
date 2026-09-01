import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';

export interface NewEditorData {
  size: BoardSize;
  type: GameType
}
