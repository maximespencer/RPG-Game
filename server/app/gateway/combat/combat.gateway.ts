import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { CombatModifiers } from '@common/constants/combat-modifiers.const';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { LogType } from '@common/enums/journal-log-type.enum';
import { ChatEvents } from '@common/enums/socket-events/chat-events.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: true })
export class CombatGateway {
    @WebSocketServer() server: Server;
    private readonly logger = new Logger(CombatGateway.name);

    constructor(
        private readonly combatCoordinator: CombatCoordinatorService,
        private readonly eventEmitter: EventEmitter2,
        private readonly roomsService: RoomsService,
        private readonly userStatisticsService: UserStatisticsService,
    ) {}

    afterInit() {
        this.combatCoordinator.afterInit(
            (roomId: string, remaining: number) => {
                this.server.to(roomId).emit(
                    CombatEvents.CombatTimerTick,
                    { remaining }
                );
            }
        );
    }

    @SubscribeMessage(CombatEvents.StartCombat)
    handleStartCombatFromSocket(@MessageBody() data: {
        roomId: string;
        combatRoomId: string;
        attacker: CombatPlayer;
        defender: CombatPlayer;
        board: GameBoard
    }) {
        this.handleStartCombat(data);
    }

    @OnEvent(CombatEvents.StartVirtualPlayerCombat)
    handleStartCombatFromEvent(data: { roomId: string; combatRoomId: string; attacker: CombatPlayer; defender: CombatPlayer; board: GameBoard }) {
        this.handleStartCombat(data);
    }

    @SubscribeMessage(CombatEvents.MakeChoice)
    handleMakeChoice(@MessageBody() data: { combatRoomId: string; playerName: string; choice: CombatChoice }) {
        const board = this.combatCoordinator.getBoard(data.combatRoomId);
        if (!board) return;
        this.combatCoordinator.makeChoice(data, (combat, report) => this.dispatchCombatRoundEnd(combat, board, report));
    }

    @SubscribeMessage(CombatEvents.PopupClose)
    handlePopupClose(@MessageBody() roomId: string) {
        this.combatCoordinator.closePopup(roomId);
    }

    handleStartCombat(@MessageBody() data: {
        roomId: string;
        combatRoomId: string;
        attacker: CombatPlayer;
        defender: CombatPlayer;
        board: GameBoard
    }) {
        const attackerIsBot = data.attacker.player.isVirtual;
        const defenderIsBot = data.defender.player.isVirtual;

        if (attackerIsBot && defenderIsBot) {
            const botResult = this.combatCoordinator.startCombat(data,
                (combatToStart, report) => {
                    setTimeout(() => {
                        this.dispatchCombatRoundEnd(combatToStart, data.board, report);
                    }, VIRTUAL_PLAYER_CONSTS.handleCombatEndTimeout);
                }
            );

            if (!botResult || botResult.type === 'IGNORED_SAME_TEAM') return;

            const botCombat = botResult.combat;

            this.server.to(data.roomId).emit(CombatEvents.CombatStarted, botCombat);
            this.eventEmitter.emit(
                GameStatsEvents.NewCombat,
                data.roomId,
                data.attacker.player.playerId,
                data.defender.player.playerId
            );
            return;
        }

        const result = this.combatCoordinator.startCombat(data,
            (combatToStart, report) => this.dispatchCombatRoundEnd(combatToStart, data.board, report)
        );
        if (!result || result.type === 'IGNORED_SAME_TEAM') return;
        const combat = result.combat;
        this.server.to(data.roomId).emit(CombatEvents.CombatStarted, combat);
        const {attacker,defender}=data;
        const attackerPlayer=attacker.player;
        const defenderPlayer=defender.player;
        const attackerName=attackerPlayer.character.characterName;
        const defenderName=defenderPlayer.character.characterName;
        this.eventEmitter.emit(
            GameStatsEvents.NewCombat,
            data.roomId,
            attackerPlayer.playerId,
            defenderPlayer.playerId);

        this.server.to(data.roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [attackerName, defenderName],
            type: LogType.CombatStart,
            globalType: LogType.CombatLog
        });

    }

    async handleCombatRoundEnd(combat: Combat, board: GameBoard, report: CombatRoundReport) {
        this.server.to(combat.roomId).emit(CombatEvents.CombatRoundReport, { combat, report });
        const {attacker,defender}=combat;
        const attackerPlayer=attacker.player;
        const defenderPlayer=defender.player;
        const attackerName=attackerPlayer.character.characterName;
        const defenderName=defenderPlayer.character.characterName;
        this.eventEmitter.emit(
            GameStatsEvents.CombatRoundDamage,
            combat.roomId,
            report,
            combat.attacker.player.playerId,
            combat.defender.player.playerId
        );
        this.server.to(combat.roomId).emit(ChatEvents.SendLog, {
            mentionedPlayers: [attackerName, defenderName],
            type: LogType.CombatResult,
            globalType: LogType.CombatLog,
            data: this.getCombatData(combat.combatRoomId),
            combatReport: report
        });

        const result = this.combatCoordinator.handleCombatRoundEnd(combat);
        if (result && result.type === 'GAME_OVER') {
            const gameWinner = result.payload;
            const game = this.roomsService.findGameByRoomId(combat.roomId);
            const winner = game && this.roomsService.findPlayer(game, gameWinner);
            if (!game || !winner) return;

            await this.userStatisticsService.completeGame(game, [winner.playerId]);

            this.server.to(combat.roomId).emit(
                CombatEvents.GameOver,
                { winner: gameWinner, roomId: combat.roomId, board }
            );
            this.eventEmitter.emit(
                GameStatsEvents.GameWinner,
                combat.roomId,
                gameWinner,
                combat.attacker.player.playerId,
                combat.defender.player.playerId,
            );

            this.server.to(combat.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: ['all'],
                type: LogType.GameEnd,
                globalType: LogType.GameLog,
                data: [this.getActivePlayersName(combat.roomId)],
            });
            this.eventEmitter.emit(GameStatsEvents.GameEndedTime, combat.roomId, new Date());
            this.combatCoordinator.cleanupAfterGameEnd(combat);
            return;
        }

        if (combat.isFinished) this.handleCombatEnd(combat, board);
        else this.handleStartNewRound(combat, board);
    }

    private dispatchCombatRoundEnd(combat: Combat, board: GameBoard, report: CombatRoundReport): void {
        void Promise.resolve(this.handleCombatRoundEnd(combat, board, report)).catch((error) => {
            this.logger.error(
                `Failed to finalize combat round for room ${combat.roomId}`,
                error instanceof Error ? error.stack : String(error),
            );
        });
    }

    private computeFinalStats(player: CombatPlayer): { atk: number; def: number } {
        let atk = CombatModifiers.Base;
        let def = CombatModifiers.Base;

        if (player.isOnIce) {
            atk += CombatModifiers.IcePenalty;
            def += CombatModifiers.IcePenalty;
        }

        switch (player.choice) {
            case CombatChoice.Attack:
                atk += CombatModifiers.AttackBonus;
                break;
            case CombatChoice.Defense:
                def += CombatModifiers.DefenseBonus;
                break;
            default:
                break;
        }
        return { atk, def };
    }

    private getCombatData(combatRoomId: string): string[] {
        const attacker = this.combatCoordinator.getCombatPlayerData(combatRoomId, 'attacker');
        const defender = this.combatCoordinator.getCombatPlayerData(combatRoomId, 'defender');
        const atkStats = this.computeFinalStats(attacker);
        const defStats = this.computeFinalStats(defender);

        return [atkStats.atk.toString(), atkStats.def.toString(), defStats.atk.toString(), defStats.def.toString()];
    }

    private getActivePlayersName(roomId: string): string {
        const game = this.roomsService.findGameByRoomId(roomId);
        return game.players.filter((p) => p.isActive).map((p) => p.character.characterName).join(', ');
    }

    private handleStartNewRound(combat: Combat, board: GameBoard) {
        const newCombat = this.combatCoordinator.startNewRound(combat, board, (endedCombat, report) =>
            this.dispatchCombatRoundEnd(endedCombat, board, report),);
        this.server.to(combat.roomId).emit(CombatEvents.NewRound, newCombat);
    }

    private handleCombatEnd(combat: Combat, board: GameBoard) {
        const { originalAttackerHP, originalDefenderHP, updatedBoard, updatedPlayers } = this.combatCoordinator.handleCombatEnd(combat, board);
        this.server.to(combat.roomId).emit(CombatEvents.CombatEnded,
            {
                combat: {
                    ...combat,
                    attacker: {
                        ...combat.attacker,
                        player: { ...combat.attacker.player, nLifePoints: originalAttackerHP }
                    },
                    defender: {
                        ...combat.defender,
                        player: { ...combat.defender.player, nLifePoints: originalDefenderHP }
                    }
                },
                winner: combat.winner,
                board: updatedBoard,
                players: updatedPlayers,
                roomId: combat.roomId,
            }
        );
        this.eventEmitter.emit(GameStatsEvents.CombatDone,
            combat.roomId,
            combat.winner?.character.characterName,
            combat.attacker.player.playerId,
            combat.defender.player.playerId
        );

        if (combat.winner) {
            let loserName: string;
            const winnerName = combat.winner.character.characterName;
            if (combat.winner.playerId === combat.attacker.player.playerId) {
                loserName = combat.defender.player.character.characterName;
            }
            else {
                loserName = combat.attacker.player.character.characterName;
            }
            this.server.to(combat.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [winnerName, loserName],
                type: LogType.CombatWin,
                globalType: LogType.CombatLog
            });
        }
        else {
            this.server.to(combat.roomId).emit(ChatEvents.SendLog, {
                mentionedPlayers: [combat.attacker.player.character.characterName, combat.defender.player.character.characterName],
                type: LogType.CombatDraw,
                globalType: LogType.CombatLog
            });
        }

        this.combatCoordinator.deleteCombatBoard(combat);

        this.combatCoordinator.handleVirtualPlayerCombatEnd(combat);
    }
}
