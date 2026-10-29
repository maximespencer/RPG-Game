import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ActionService {

    private changeTileType(position: Vec2, board: GameBoard, newTileType: TileType) {

        const oldTile = board.tiles.find(tile => tile.position.x === position.x && tile.position.y === position.y);
        oldTile.type = newTileType;
    }

    private updateBoard(game: Game, newBoard: GameBoard) {
        game.board = newBoard;
        return game.board;
    }

    toggleDoor(game: Game, position: Vec2, tileType: TileType) {
        const newBoard = structuredClone(game.board);

        if (tileType === TileType.ClosedDoor) {
            this.changeTileType(position, newBoard, TileType.OpenedDoor);
        } else {
            this.changeTileType(position, newBoard, TileType.ClosedDoor);
        }

        const updatedBoard = this.updateBoard(game, newBoard);
        return updatedBoard;
    }

    buildFlagRequestMessage(currName: string, isGiving: boolean): string {
        return isGiving
            ? `${currName} souhaite te donner le drapeau. Acceptes-tu ?`
            : `${currName} te demande le drapeau. Acceptes-tu ?`;
    }

    applyFlagTransfer(currPlayer: Player, targetPlayer: Player, isGiving: boolean) {
        currPlayer.hasFlag = !isGiving;
        targetPlayer.hasFlag = isGiving;
    }
}
