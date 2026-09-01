import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BONUS_VALUE, DEFAULT_VALUE, MAX_WINS } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CombatStateService {
    constructor(
        private readonly gameService: GameService,
        private readonly roomsService: RoomsService,
    ) {}

    incrementWins(roomId: string, player: Player): void {
        player.nWins += 1;
    }

    restoreLifePointsAfterCombat(combat: Combat): void {
        const { attacker, defender } = combat;

        if (attacker.player.nLifePoints <= 0) {
            attacker.player.nLifePoints = this.getMaxLifePoints(attacker);
        }
        if (defender.player.nLifePoints <= 0) {
            defender.player.nLifePoints = this.getMaxLifePoints(defender);
        }
    }

    checkGameWinner(combat: Combat): string | null {
        const attacker = combat.attacker.player.character.characterName;
        const defender = combat.defender.player.character.characterName;
        if (combat.attacker.player.nWins >= MAX_WINS) return attacker;
        if (combat.defender.player.nWins >= MAX_WINS) return defender;
        return null;
    }

    resetLoserPosition(combat: Combat, board: GameBoard): { updatedBoard: GameBoard; updatedPlayers: Player[] } {
        const game = this.roomsService.findGameByRoomId(combat.roomId);
        if (!game) return { updatedBoard: board, updatedPlayers: [] };

        const gameBoard = game.board;

        if (!combat.winner) {
            this.resetBothPlayersPositions(combat, board, gameBoard, game);
        } else {
            this.resetSingleLoserPosition(combat, board, gameBoard, game);
        }


        this.updatePlayersStats(combat, game);

        return { updatedBoard: gameBoard, updatedPlayers: game.players };
    }

    private resetBothPlayersPositions(combat: Combat, combatBoard: GameBoard, gameBoard: GameBoard, game: Game): void {
        [combat.attacker.player, combat.defender.player].forEach(combatPlayer => {
            if (this.isPlayerActive(combatPlayer, game)) {
                this.gameService.dropFlag(game, combatPlayer);
                this.resetPlayerPosition(combatPlayer, combatBoard, gameBoard, game);
            }
        });
    }

    private resetSingleLoserPosition(combat: Combat, combatBoard: GameBoard, gameBoard: GameBoard, game: Game): void {
        const loser = this.getLoser(combat);
        if (!loser || !this.isPlayerActive(loser, game)) return;
        this.gameService.dropFlag(game, loser);

        this.resetPlayerPosition(loser, combatBoard, gameBoard, game);
    }

    private isPlayerActive(player: Player, game: Game): boolean {
        const gamePlayer = game.players.find(
            gamePlayerItem => gamePlayerItem.character.characterName === player.character.characterName
        );
        return gamePlayer?.isActive ?? false;
    }

    private updatePlayersStats(combat: Combat, game: Game): void {
        const { attacker, defender } = combat;
        const attackerName = attacker.player.character.characterName;
        const defenderName = defender.player.character.characterName;
        const attackerGamePlayer = this.roomsService.findPlayer(game, attackerName);
        const defenderGamePlayer = this.roomsService.findPlayer(game, defenderName);

        if (attackerGamePlayer) {
            attackerGamePlayer.nLifePoints = combat.attacker.player.nLifePoints;
            attackerGamePlayer.nWins = combat.attacker.player.nWins;
        }
        if (defenderGamePlayer) {
            defenderGamePlayer.nLifePoints = combat.defender.player.nLifePoints;
            defenderGamePlayer.nWins = combat.defender.player.nWins;
        }
    }

    private getLoser(combat: Combat): Player | undefined {
        if (!combat.winner) return undefined;
        const { attacker, defender, winner } = combat;
        const attackerName = attacker.player.character.characterName;
        const winnerName = winner.character.characterName;
        const isAttackerWinner = attackerName === winnerName;
        return isAttackerWinner ? defender.player : attacker.player;
    }

    private resetPlayerPosition(player: Player, combatBoard: GameBoard, gameBoard: GameBoard, game: Game): void {
        this.clearPlayerFromCurrentPosition(player, combatBoard);
        const newPosition = this.findAvailablePosition(player, combatBoard, game.roomId);
        this.movePlayerToPosition(player, newPosition, combatBoard);
        this.synchronizeWithGameBoard(player, gameBoard, game);
        this.updateCurrentPlayerIfNeeded(player, game);
    }

    private clearPlayerFromCurrentPosition(player: Player, board: GameBoard): void {
        const currentTile = this.gameService.findTileFromPosition(player.position, board);
        if (currentTile) {
            currentTile.player = null;
        }
    }

    private findAvailablePosition(player: Player, board: GameBoard, roomId: string) {
        let targetTile = this.gameService.findTileFromPosition(player.initPosition, board);

        if (!targetTile || targetTile.player) {
            targetTile = this.gameService.findNearestFreeTile(player.initPosition, board, roomId);
        }

        return targetTile.position;
    }

    private movePlayerToPosition(player: Player, position: Vec2, board: GameBoard): void {
        player.position = structuredClone(position);
        const targetTile = this.gameService.findTileFromPosition(position, board);
        if (targetTile) {
            targetTile.player = player;
        }
    }

    private synchronizeWithGameBoard(player: Player, gameBoard: GameBoard, game: Game): void {
        const gamePlayer = this.roomsService.findPlayer(game, player.character.characterName);
        if (!gamePlayer) return;

        this.clearPlayerFromCurrentPosition(gamePlayer, gameBoard);
        const newPosition = this.findAvailablePosition(gamePlayer, gameBoard, game.roomId);
        this.movePlayerToPosition(gamePlayer, newPosition, gameBoard);
    }

    private updateCurrentPlayerIfNeeded(player: Player, game: Game): void {
        if (game.currPlayer?.character.characterName === player.character.characterName) {
            game.currPlayer.position = structuredClone(player.position);
        }
    }

    private getMaxLifePoints(combatPlayer: CombatPlayer): number {
        const hasLifeBonus = combatPlayer.player.character.bonusPlus2 === AttributeEnum.Life;
        return hasLifeBonus ? BONUS_VALUE : DEFAULT_VALUE;
    }
}
