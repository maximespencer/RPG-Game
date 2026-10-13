import { RoomsService } from '@app/services/rooms/rooms.service';
import { Game } from '@common/interfaces/game.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { InteractionIntent } from '@common/interfaces/interaction-intent.interface';
import { Player } from '@common/interfaces/player.interface';
import { ObjectType } from '@common/enums/object-type.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Vec2 } from '@common/interfaces/vec2';
import { Injectable } from '@nestjs/common';

export interface InteractionContext {
    game: Game;
    player: Player;
    target: GameTile;
}

/** Shared authoritative guard used by every game interaction. */
@Injectable()
export class InteractionService {
    constructor(private readonly roomsService: RoomsService) {}

    resolve(socketId: string, intent: InteractionIntent): InteractionContext | null {
        const game = this.roomsService.findGameByRoomId(intent.roomId);
        if (!game?.currPlayer || game.currPlayer.socketId !== socketId) return null;
        if (!game.currPlayer.isActive || game.currPlayer.isFrozen) return null;
        if ((game.actionsRemaining ?? 0) <= 0 || !game.currPlayer.position) return null;

        const target = game.board.tiles.find(tile =>
            tile.position.x === intent.targetPosition.x &&
            tile.position.y === intent.targetPosition.y
        );
        if (!target || !this.isValidTarget(game, game.currPlayer, target)) return null;

        return { game, player: game.currPlayer, target };
    }

    consume(game: Game) {
        game.actionsRemaining = Math.max(0, (game.actionsRemaining ?? 0) - 1);
    }

    getActionablePositions(socketId: string, roomId: string): Vec2[] {
        const game = this.roomsService.findGameByRoomId(roomId);
        if (!game?.currPlayer || game.currPlayer.socketId !== socketId ||
            !game.currPlayer.isActive || game.currPlayer.isFrozen ||
            (game.actionsRemaining ?? 0) <= 0) return [];
        return game.board.tiles
            .filter(tile => this.isValidTarget(game, game.currPlayer, tile) && this.hasInteraction(game, game.currPlayer, tile))
            .map(tile => tile.position);
    }

    private isNeighbor(player: Player, target: GameTile): boolean {
        const position = player.position;
        if (!position) return false;
        const distance = Math.abs(position.x - target.position.x) +
            Math.abs(position.y - target.position.y);
        return distance === 1;
    }

    private isValidTarget(game: Game, player: Player, target: GameTile): boolean {
        if (this.isNeighbor(player, target)) return true;
        const sanctuaryId = target.items.find(item => item.sanctuaryId)?.sanctuaryId;
        if (!sanctuaryId || !player.position) return false;
        return game.board.tiles.some(tile =>
            this.isNeighbor(player, tile) &&
            tile.items.some(item => item.sanctuaryId === sanctuaryId &&
                (item.type === ObjectType.FightSanctuary || item.type === ObjectType.HealingSanctuary))
        );
    }

    // Centralized interaction matrix; clients only render the resulting positions.
    // eslint-disable-next-line complexity
    private hasInteraction(game: Game, player: Player, target: GameTile): boolean {
        const sanctuary = target.items.find(item => item.sanctuaryId &&
            (item.type === ObjectType.FightSanctuary || item.type === ObjectType.HealingSanctuary));
        if (sanctuary) return !this.hasUsedSanctuaryType(game, player, sanctuary.type);

        if (target.player) {
            const sameTeam = game.gameMode === GameType.Ctf && (game.teams?.some(team =>
                team.members.some(member => member.playerId === player.playerId) &&
                team.members.some(member => member.playerId === target.player?.playerId)
            ) ?? false);
            if (sameTeam) return player.hasFlag || target.player.hasFlag;
            const playerTile = this.tileAtPlayer(game, player);
            return !(playerTile?.teleportationData?.sharedId &&
                playerTile.teleportationData.sharedId === target.teleportationData?.sharedId);
        }
        if (target.type === TileType.ClosedDoor || target.type === TileType.OpenedDoor) return true;

        const currentTile = this.tileAtPlayer(game, player);
        const currentShuttle = currentTile?.items.some(item => item.type === ObjectType.Shuttle);
        const targetShuttle = target.items.some(item => item.type === ObjectType.Shuttle);
        if (!currentShuttle && targetShuttle) return true;
        if (currentShuttle && !targetShuttle) return this.isValidUnboardTarget(target);
        return false;
    }

    private tileAtPlayer(game: Game, player: Player): GameTile | undefined {
        return game.board.tiles.find(tile => tile.position.x === player.position?.x && tile.position.y === player.position?.y);
    }

    private isValidUnboardTarget(target: GameTile): boolean {
        const allowedTypes = [TileType.Moon, TileType.Teleportation, TileType.OpenedDoor, TileType.Ice, TileType.Sky];
        return allowedTypes.includes(target.type) && !target.player && !target.items.some(item =>
            item.type === ObjectType.Shuttle || item.type === ObjectType.FightSanctuary || item.type === ObjectType.HealingSanctuary
        );
    }

    private hasUsedSanctuaryType(game: Game, player: Player, sanctuaryType: ObjectType): boolean {
        return Object.entries(game.sanctuaryStates ?? {}).some(([sanctuaryId, state]) =>
            state.player.playerId === player.playerId && game.board.tiles.some(tile =>
                tile.items.some(item => item.sanctuaryId === sanctuaryId && item.type === sanctuaryType)
            )
        );
    }
}
