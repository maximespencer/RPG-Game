import { DOUBLE_MULTIPLIER, DOUBLE_OR_NOTHING_PROBABILITY, NORMAL_HEAL_AMOUNT } from '@app/constants/action.service.const';
import { SANCTUARY_BONUS_DOUBLE, SANCTUARY_BONUS_NOTHING } from '@app/constants/sanctuary-bonus.const';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { SanctuaryData } from '@common/interfaces/sanctuary-data.interface';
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


    normalHealing(player: Player, maxLifePoints: number): number {
        const currentLifePoints = player.nLifePoints;
        const missingLifePoints = maxLifePoints - currentLifePoints;
        let newLifePoints;
        if (missingLifePoints >= NORMAL_HEAL_AMOUNT) {
            newLifePoints = currentLifePoints + NORMAL_HEAL_AMOUNT;
            return newLifePoints;
        }
        newLifePoints = currentLifePoints + missingLifePoints;
        return newLifePoints;
    }

    doubleOrNothingCombat() {
        return Math.random() < DOUBLE_OR_NOTHING_PROBABILITY
            ? SANCTUARY_BONUS_NOTHING
            : SANCTUARY_BONUS_DOUBLE;
    }

    doubleOrNothingHealing(player: Player, maxLifePoints: number): number {
        const currLifePoints = player.nLifePoints;
        const newLifePoints = this.normalHealing(player, maxLifePoints);
        const roll = Math.random() < DOUBLE_OR_NOTHING_PROBABILITY ? 0 : 1;

        if (roll === 0) {
            return currLifePoints;
        }
        const doubleHealLifePoints = currLifePoints + (newLifePoints - currLifePoints) * DOUBLE_MULTIPLIER;

        if (doubleHealLifePoints > maxLifePoints) return maxLifePoints;

        return doubleHealLifePoints;

    }
    useSanctuary(game: Game, player: Player, sanctuaryId: string, sanctuaryType: ObjectType, bonus?: number) {
        let sanctuary: SanctuaryData = game.sanctuaryStates[sanctuaryId];

        if (!sanctuary) {
            sanctuary = {
                active: true,
                activeRounds: 0,
                player,     // assign current player
            };
            game.sanctuaryStates[sanctuaryId] = sanctuary;

            if (sanctuaryType === ObjectType.FightSanctuary) sanctuary.combatBonus = bonus;
        }

    }

}
