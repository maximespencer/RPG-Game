import { GameStatsMap } from '@app/interfaces/game-stats-map.interface';
import { getNumTileType } from '@app/utils/functions/getNumTileType.function';
import { GameType } from '@common/enums/game-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Character } from '@common/interfaces/character.interface';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { Game } from '@common/interfaces/game.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { Player } from '@common/interfaces/player.interface';
import { Team } from '@common/enums/team.enum';
import { Injectable } from '@nestjs/common';

// The team of a player in a CTF game (undefined outside CTF).
export const teamOfPlayer = (game: Game, playerId: string): Team | undefined =>
    game.teams?.find((team) => team.members.some((member) => member.playerId === playerId))?.name;

@Injectable()
/**
 * Holds and handles data for game stats
 */
export class StatsStateService {

    // the key is roomId of the game
    private readonly gamesStats: Map<string, GameStatsMap> = new Map<string, GameStatsMap>();

    /**
     * Creates a new gameStats object and adds it to the map from a Game object
     */
    createNewGameStats(game: Game): void {
        const stats = this.findStatsWithRoomId(game.roomId);

        if (stats) return;

        const playersStatsMap: Map<string, PlayerStats> = this.createPlayerStatsMap(game);

        const newStats: GameStats = {
            roomId: game.roomId,
            board: game.board,
            playersStats: playersStatsMap,
            startTime: new Date(),
            endTime: new Date(),
            nTurns: 0,
            visitedTiles: new Set<string>(),
            usedDoors: new Set<string>(),
        };

        const numTeleportationTiles: number = getNumTileType(TileType.Teleportation, game.board.tiles);
        if (numTeleportationTiles > 0) newStats.nTeleportations = 0;
        if (game.gameMode === GameType.Ctf) newStats.flagHolders = new Set<string>();

        const nRetrieval = this.getNumVirtualPlayers(game);

        this.gamesStats.set(game.roomId, { gameStats: newStats, nStatsRetrieval: nRetrieval });
    }

    findStatsWithRoomId(roomId: string): GameStats | undefined {
        return this.gamesStats.get(roomId)?.gameStats;
    }

    findPlayerWithId(id: string, playersMap: Map<string, PlayerStats>): PlayerStats | undefined {
        return playersMap.get(id);
    }

    destroyStats(roomId: string): void {
        this.gamesStats.delete(roomId);
    }

    getRetrievalCount(roomId: string): number {
        return this.gamesStats.get(roomId)?.nStatsRetrieval ?? 0;
    }

    increaseRetrievalCount(roomId: string): void {
        const stats = this.gamesStats.get(roomId);
        if (stats) {
            stats.nStatsRetrieval++;
        }
    }

    // A drop-in arriving after the start: its line starts empty, like everyone's did.
    addPlayerStats(roomId: string, player: Player, team?: Team): void {
        const gameStats = this.findStatsWithRoomId(roomId);
        if (!gameStats || gameStats.playersStats.has(player.playerId)) return;
        gameStats.playersStats.set(player.playerId, this.createNewPlayerStats(player, team));
    }

    setPlayerLeft(roomId: string, playerId: string, hasLeft: boolean): void {
        const playerStats = this.findStatsWithRoomId(roomId)?.playersStats.get(playerId);
        if (playerStats) playerStats.hasLeft = hasLeft;
    }

    // A player counted as gone (PlayerQuit) came back, and will retrieve the stats themselves.
    decreaseRetrievalCount(roomId: string): void {
        const stats = this.gamesStats.get(roomId);
        if (stats && stats.nStatsRetrieval > 0) {
            stats.nStatsRetrieval--;
        }
    }

    private createPlayerStatsMap(game: Game): Map<string, PlayerStats> {
        const newMap: Map<string, PlayerStats> = new Map<string, PlayerStats>();

        for (const player of game.players) {
            const newStats: PlayerStats = this.createNewPlayerStats(player, teamOfPlayer(game, player.playerId));
            newMap.set(player.playerId, newStats);
        }

        return newMap;
    }

    private createNewPlayerStats(player: Player, team?: Team): PlayerStats {
        const character: Character = player.character;

        const newStats: PlayerStats = {
            player: {
                characterName: character.characterName,
                avatarSelected: structuredClone(character.avatarSelected),
            },
            nameColor: player.accountNameColor ?? null,
            playerId: player.playerId,
            nCombats: 0,
            nVictories: 0,
            nDraws: 0,
            nTotalLostHP: 0,
            nTotalTakenHP: 0,
            nFlagPickups: 0,
            visitedTiles: new Set<string>(),
        };
        // CTF only: the stats page shows who played together.
        if (team) newStats.team = team;
        return newStats;
    }

    private getNumVirtualPlayers(game: Game): number {
        const virtualPlayers = game.players.filter(player => player.isVirtual);
        return virtualPlayers.length;
    }

}
