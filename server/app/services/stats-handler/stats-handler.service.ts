import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { StatsStateService } from '@app/services/stats-state/stats-state.service';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { Team } from '@common/enums/team.enum';
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

@Injectable()
export class StatsHandlerService {

    constructor(private readonly statsState: StatsStateService) {}

    // ==== STATS RETRIEVAL AND REMOVAL ==== //

    getGameStats(roomId: string): GameStats | undefined {
        return this.statsState.findStatsWithRoomId(roomId);
    }

    deleteGameStats(roomId: string): void {
        this.statsState.destroyStats(roomId);
    }

    addRetrievalCount(roomId: string): void {
        this.statsState.increaseRetrievalCount(roomId);
    }

    getRetrievalCount(roomId: string): number {
        return this.statsState.getRetrievalCount(roomId);
    }

    // ==== EVENT LISTENING ==== //

    @OnEvent(GameStatsEvents.NewGameStart)
    handleCreateNewGameStats(game: Game) {
        this.statsState.createNewGameStats(game);
    }

    @OnEvent(GameStatsEvents.NewTurn)
    handleNewTurn(roomId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;
        gameStats.nTurns++;
    }

    @OnEvent(GameStatsEvents.TileVisited)
    handleTileVisited(roomId: string, newPosition: Vec2, playerId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        const playerStats = this.statsState.findPlayerWithId(playerId, gameStats.playersStats);
        if (!playerStats) return;
        const tileId = this.stringifyPosition(newPosition);

        if (!this.isValueInStringSet(tileId, gameStats.visitedTiles)) {
            gameStats.visitedTiles.add(tileId);
        }

        if (!this.isValueInStringSet(tileId, playerStats.visitedTiles)) {
            playerStats.visitedTiles.add(tileId);
        }
    }

    @OnEvent(GameStatsEvents.DoorUsed)
    handleUsedDoors(roomId: string, position: Vec2) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        const tileId = this.stringifyPosition(position);

        if (!this.isValueInStringSet(tileId, gameStats.usedDoors)) {
            gameStats.usedDoors.add(tileId);
        }
    }

    @OnEvent(GameStatsEvents.GameEndedTime)
    handleEndTime(roomId: string, endTime: Date) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        gameStats.endTime = endTime;
    }

    @OnEvent(GameStatsEvents.CombatDone)
    @OnEvent(GameStatsEvents.GameWinner)
    handleGameWinner(roomId: string, winnerName: string | undefined, attackerId: string, defenderId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        const attacker = this.statsState.findPlayerWithId(attackerId, gameStats.playersStats);
        const defender = this.statsState.findPlayerWithId(defenderId, gameStats.playersStats);

        if (!attacker || !defender) return;

        if (!winnerName) {
            attacker.nDraws++;
            defender.nDraws++;
        } else if (attacker.player.characterName === winnerName) {
            attacker.nVictories++;
        } else {
            defender.nVictories++;
        }
    }

    @OnEvent(GameStatsEvents.NewCombat)
    handleNewCombat(roomId: string, attackerId: string, defenderId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        const attacker = this.statsState.findPlayerWithId(attackerId, gameStats.playersStats);
        const defender = this.statsState.findPlayerWithId(defenderId, gameStats.playersStats);

        if (!attacker || !defender) return;

        attacker.nCombats++;
        defender.nCombats++;
    }

    @OnEvent(GameStatsEvents.CombatRoundDamage)
    handleCombatDamage(roomId: string, report: CombatRoundReport, attackerId: string, defenderId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats) return;

        const attacker = this.statsState.findPlayerWithId(attackerId, gameStats.playersStats);
        const defender = this.statsState.findPlayerWithId(defenderId, gameStats.playersStats);

        if (!attacker || !defender) return;

        const damageToAttacker = report.damageToAttacker;
        const damageToDefender = report.damageToDefender;

        attacker.nTotalLostHP += damageToAttacker;
        attacker.nTotalTakenHP += damageToDefender;

        defender.nTotalLostHP += damageToDefender;
        defender.nTotalTakenHP += damageToAttacker;
    }

    @OnEvent(GameStatsEvents.PlayerQuit)
    handlePlayerQuit(roomId: string, playerId?: string) {
        this.addRetrievalCount(roomId);
        if (playerId) this.statsState.setPlayerLeft(roomId, playerId, true);
    }

    @OnEvent(GameStatsEvents.PlayerJoined)
    handlePlayerJoined(roomId: string, player: Player, isReturning: boolean, team?: Team) {
        if (isReturning) {
            this.statsState.decreaseRetrievalCount(roomId);
            this.statsState.setPlayerLeft(roomId, player.playerId, false);
        } else this.statsState.addPlayerStats(roomId, player, team);
    }

    // Every pickup counts for the player (3.5.5.13), picking it up again after it dropped too; the
    // global count only lists each holder once (3.5.5.7).
    @OnEvent(GameStatsEvents.FlagHolder)
    handleFlagHolder(roomId: string, playerId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (!gameStats || !gameStats.flagHolders) return;

        if (!this.isValueInStringSet(playerId, gameStats.flagHolders)) {
            gameStats.flagHolders.add(playerId);
        }
        const playerStats = this.statsState.findPlayerWithId(playerId, gameStats.playersStats);
        if (playerStats) playerStats.nFlagPickups = (playerStats.nFlagPickups ?? 0) + 1;
    }

    // Only counted on a map with teleportation tiles: nTeleportations is undefined otherwise (3.5.5.5).
    @OnEvent(GameStatsEvents.Teleportation)
    handleTeleportation(roomId: string) {
        const gameStats = this.statsState.findStatsWithRoomId(roomId);
        if (gameStats?.nTeleportations !== undefined) gameStats.nTeleportations++;
    }

    // ==== HELPER FUNCTIONS ==== //

    private stringifyPosition(position: Vec2): string {
        return `${position.x}-${position.y}`;
    }

    private isValueInStringSet(value: string, set: Set<string>): boolean {
        return set.has(value);
    }
}
