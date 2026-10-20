import { VIRTUAL_PLAYER_CONSTS } from '@app/constants/virtual-player.consts';
import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { CombatService } from '@app/services/combat/combat.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { TimerService } from '@app/services/timer/timer.service';
import { GameDelayUtils } from '@app/utils/game-delay.utils';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { GameType } from '@common/enums/game-type.enum';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class CombatCoordinatorService {

    private combatBoards = new Map<string, GameBoard>();

    @Inject(CombatService) private readonly combatService: CombatService;
    @Inject(CombatStateService) private readonly combatState: CombatStateService;
    @Inject(TimerService) private readonly timerService: TimerService;
    @Inject(CombatTimerService) private readonly combatTimerService: CombatTimerService;
    @Inject(RoomsService) private readonly roomsService: RoomsService;
    @Inject(EventEmitter2) private readonly eventEmitter: EventEmitter2;

    afterInit(registerEmitCallback: (roomId: string, remaining: number) => void) {
        const original = this.combatTimerService.startCombatTimer.bind(this.combatTimerService);
        this.combatTimerService.startCombatTimer = (combatRoomId: string, duration: number, onEnd: () => void) => {
            this.combatTimerService.onCombatTick(combatRoomId, (remaining: number) => {
                const combat = this.combatService.getCombat(combatRoomId);
                if (!combat) return;
                registerEmitCallback(combat.roomId, remaining);
            });
            original(combatRoomId, duration, onEnd);
        };
    }

    startCombat(data: {
        roomId: string,
        combatRoomId: string,
        attacker: CombatPlayer,
        defender: CombatPlayer,
        board: GameBoard
    }, onCombatEndCallback) {
        const { roomId, combatRoomId, attacker, defender, board } = data;
        const game = this.roomsService.findGameByRoomId(roomId);
        if (game.gameMode === GameType.Ctf) {
            const teamA = this.roomsService.getTeamOfPlayer(game, attacker.player.character.characterName);
            const teamB = this.roomsService.getTeamOfPlayer(game, defender.player.character.characterName);
            if (teamA === teamB) return { type: 'IGNORED_SAME_TEAM' };
        }
        this.timerService.pauseTimer(roomId);
        this.combatBoards.set(combatRoomId, board);
        const combat = this.combatService.startCombat({
            ...data,
            onCombatEnd: (endedCombat, report) =>
                onCombatEndCallback(endedCombat, report)
        });
        return {
            type: 'STARTED',
            combat
        };
    }

    makeChoice(data: { combatRoomId: string, playerName: string, choice: CombatChoice }, onCombatEndCallback) {
        const { combatRoomId } = data;
        const board = this.combatBoards.get(combatRoomId);
        if (!board) return;

        this.combatService.makeChoice({
            ...data,
            onCombatEnd: (endedCombat, report) => {
                onCombatEndCallback(endedCombat, report);
            }
        });
    }

    closePopup(roomId: string) {
        this.timerService.resumeTimer(roomId);
    }

    handleCombatRoundEnd(combat: Combat) {
        const game = this.roomsService.findGameByRoomId(combat.roomId);
        if (!game) return;
        if (game.gameMode === GameType.Classic) {
            const gameWinner = this.combatState.checkGameWinner(combat);
            if (gameWinner) {

                return {
                    type: 'GAME_OVER',
                    payload: gameWinner
                };
            }

        }
        return null;
    }

    startNewRound(combat: Combat, board: GameBoard, onCombatEndCallback: (combat: Combat, report: CombatRoundReport) => void) {
        return this.combatService.startCombat({
            roomId: combat.roomId,
            combatRoomId: combat.combatRoomId,
            attacker: combat.attacker,
            defender: combat.defender,
            board,
            onCombatEnd: (endedCombat, report) => onCombatEndCallback(endedCombat, report),
        });
    }

    cleanupAfterGameEnd(combat: Combat) {
        this.timerService.stopTimer(combat.roomId);
        this.combatTimerService.stopCombatTimer(combat.combatRoomId);
        this.combatBoards.delete(combat.combatRoomId);
        this.roomsService.deleteGame(combat.roomId);
    }

    deleteCombatBoard(combat: Combat) {
        this.combatBoards.delete(combat.combatRoomId);
    }

    getBoard(combatRoomId: string) {
        return this.combatBoards.get(combatRoomId);
    }

    handleCombatEnd(combat: Combat, board: GameBoard) {
        const originalAttackerHP = combat.attacker.player.nLifePoints;
        const originalDefenderHP = combat.defender.player.nLifePoints;

        this.combatState.restoreLifePointsAfterCombat(combat);

        const { updatedBoard, updatedPlayers } = this.combatState.resetLoserPosition(combat, board);
        return { originalAttackerHP, originalDefenderHP, updatedBoard, updatedPlayers };
    }

    async handleVirtualPlayerCombatEnd(combat: Combat) {
        const game = this.roomsService.findGameByRoomId(combat.roomId);
        const curr = game?.currPlayer;

        if (!curr?.isVirtual) return;

        const isVirtualPlayerInCombat =
            combat.attacker.player.playerId === curr.playerId ||
            combat.defender.player.playerId === curr.playerId;

        if (!isVirtualPlayerInCombat) return;

        await GameDelayUtils.delayRandom(
            VIRTUAL_PLAYER_CONSTS.closePopUpDelay,
            VIRTUAL_PLAYER_CONSTS.closePopUpDelay
        );
        this.timerService.resumeTimer(combat.roomId);

        const winner = combat.winner;

        if (winner && winner.playerId === curr.playerId) {
            this.eventEmitter.emit(CombatEvents.VirtualPlayerCombatEnded, {
                roomId: combat.roomId,
                playerId: curr.playerId,
            });
        } else {
            this.eventEmitter.emit(TurnEvents.VirtualPlayerTurnEnded, {
                roomId: combat.roomId,
                playerId: curr.playerId,
            });
        }
    }

    resetLoserPosition(combat, board) {
        return this.combatState.resetLoserPosition(combat, board);
    }

    restoreLifePointsAfterCombat(combat) {
        this.combatState.restoreLifePointsAfterCombat(combat);
    }

    forceEndCombatOnAbandon(playerName: string, roomId: string) {
        return this.combatService.forceEndCombatOnAbandon(playerName, roomId);
    }

    getCombatPlayerData(roomId: string, role: 'attacker' | 'defender'): CombatPlayer | null {
        const combat = this.combatService.getCombat(roomId);
        if (!combat) return null;

        return role === 'attacker' ? combat.attacker : combat.defender;
    }
}
