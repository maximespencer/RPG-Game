import { Injectable } from '@angular/core';
import { MS_CONVERSION_RATE, NUM_DECIMALS, PERCENT_BASE, SECONDS_CONVERSION_RATE } from '@app/consts/consts';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { StatsSocketEvents } from '@common/enums/socket-events/stats-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { SerializedGameStats } from '@common/interfaces/stats-interfaces/serialized-game-stats.interface';
import { map, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
/**
 * Helper for stats page + handle socket events for stats page
 */
export class StatsService {

  constructor(
    private readonly tileService: TileService,
    private readonly socketManager: SocketClientService,
  ) {}

  // ==== SOCKET COMMUNICATION ==== //

  getStats(roomId: string) {
    this.socketManager.send(StatsSocketEvents.SendStats, roomId);
  }

  onGetStats(): Observable<{ gameStats: GameStats }> {
    return this.socketManager.onObservable<{ gameStats: SerializedGameStats }>(StatsSocketEvents.SendStats)
      .pipe(
        map(({ gameStats }) => ({
          gameStats: this.normalizeReceivedStats(gameStats)
        }))
      );
  }


  // ==== STATS HANDLER ==== //

  transformGameStats(gameStats: GameStats): object {
    const totalTiles = gameStats.board.tiles.length;
    const percentVisitedTile = this.getPercentVisitedTiles(gameStats.visitedTiles, totalTiles);
    const percentUsedDoors = this.getPercentUsedDoors(gameStats.usedDoors, gameStats.board.tiles);
    const duration = this.getGameDuration(gameStats.startTime, gameStats.endTime);
    // N/A only on a map without teleportation tiles: 0 teleportations is a count like any other.
    const nTeleportations = gameStats.nTeleportations !== undefined ? `${gameStats.nTeleportations}` : 'N/A';
    const nFlagHolders = gameStats.flagHolders ? `${gameStats.flagHolders.size}` : 'N/A';

    return {
      time: duration,
      nTurns: `${gameStats.nTurns}`,
      nTeleportations,
      visitedTiles: percentVisitedTile,
      usedDoors: percentUsedDoors,
      nFlagHolders,
    };
  }

  getPercentVisitedTiles(visitedTiles: Set<string>, nTotalTiles: number): string {
    const nVisitedTiles = visitedTiles.size;
    return `${((nVisitedTiles / nTotalTiles) * PERCENT_BASE).toFixed(NUM_DECIMALS)}%`;
  }

  getNumDefeats(playerStats: PlayerStats): number {
    // A server older than the draws column sends no nDraws: 0 draws, not NaN defeats.
    return playerStats.nCombats - playerStats.nVictories - (playerStats.nDraws ?? 0);
  }

  getPlayerVisitedTilePercent(playerStats: PlayerStats, totalTiles: number): string {
    return this.getPercentVisitedTiles(playerStats.visitedTiles, totalTiles);
  }

  private getPercentUsedDoors(usedDoors: Set<string>, board: GameTile[]): string {
    const nUsedDoors = usedDoors.size;
    const nTotalDoors = this.tileService.getNumTileTypeInArray(TileType.ClosedDoor, board) +
      this.tileService.getNumTileTypeInArray(TileType.OpenedDoor, board);

    return nTotalDoors > 0 ? `${((nUsedDoors / nTotalDoors) * PERCENT_BASE).toFixed(NUM_DECIMALS)}%` : 'N/A';
  }

  private getGameDuration(startTime: Date, endTime: Date): string {
    const durationInSeconds = (endTime.getTime() - startTime.getTime()) / MS_CONVERSION_RATE;
    const minutes = Math.floor(durationInSeconds / SECONDS_CONVERSION_RATE).toString().padStart(2, '0');
    const seconds = Math.floor(durationInSeconds % SECONDS_CONVERSION_RATE).toString().padStart(2, '0');

    return `${minutes}:${seconds}`;
  }


  private normalizeReceivedStats(stats: SerializedGameStats): GameStats {
    return {
      ...stats,
      startTime: new Date(stats.startTime),
      endTime: new Date(stats.endTime),
      playersStats: new Map(
        stats.playersStats.map(([key, playerStats]) => [
          key,
          {
            ...playerStats,
            visitedTiles: new Set(playerStats.visitedTiles),
          }
        ])
      ),
      visitedTiles: new Set(stats.visitedTiles),
      usedDoors: new Set(stats.usedDoors),
      flagHolders: stats.flagHolders ? new Set(stats.flagHolders) : undefined
    };
  }

}