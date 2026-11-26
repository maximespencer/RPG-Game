import { StatsHandlerService } from '@app/services/stats-handler/stats-handler.service';
import { StatsSocketEvents } from '@common/enums/socket-events/stats-events.enum';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { SerializedGameStats } from '@common/interfaces/stats-interfaces/serialized-game-stats.interface';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class StatsGateway {

  constructor(private readonly statsHandler: StatsHandlerService) {}

  @SubscribeMessage(StatsSocketEvents.SendStats)
  handleMessage(@ConnectedSocket() client: Socket, @MessageBody() roomId: string): void {
    const gameStats = this.statsHandler.getGameStats(roomId);
    // Deleted once every player got them: a later request (an old page opened again) gets nothing.
    if (!gameStats) return;
    const serializedStats = this.serializeGameStats(gameStats);
    client.emit(StatsSocketEvents.SendStats, { gameStats: serializedStats });

    this.handleStatsDestruction(gameStats);
  }


  // ==== DATA HANDLING HELPERS ==== //

  /**
   * Makes a GameStats object into a Serialized version
   * Makes data structures like Map and Set into array for socket io compatibility
   */
  private serializeGameStats(gameStats: GameStats): SerializedGameStats {

    return {
      ...gameStats,
      startTime: gameStats.startTime.toISOString(),
      endTime: gameStats.endTime.toISOString(),
      // Those still in the game first, then those who left; otherwise in the order they joined.
      playersStats: Array.from(gameStats.playersStats.entries())
        .sort(([, a], [, b]) => Number(!!a.hasLeft) - Number(!!b.hasLeft))
        .map(([key, playerStats]) => [
          key,
          {
            ...playerStats,
            visitedTiles: Array.from(playerStats.visitedTiles),
          }
        ]),
      visitedTiles: Array.from(gameStats.visitedTiles),
      usedDoors: Array.from(gameStats.usedDoors),
      flagHolders: gameStats.flagHolders ? Array.from(gameStats.flagHolders) : undefined
    };
  }

  /**
   * Destroys the gameStats object when all players have received the stats
   */
  private handleStatsDestruction(gameStats: GameStats): void {
    this.statsHandler.addRetrievalCount(gameStats.roomId);
    const retrievalCount = this.statsHandler.getRetrievalCount(gameStats.roomId);
    const nPlayers = gameStats.playersStats.size;

    if (retrievalCount >= nPlayers) {
      this.statsHandler.deleteGameStats(gameStats.roomId);
    }
  }
}
