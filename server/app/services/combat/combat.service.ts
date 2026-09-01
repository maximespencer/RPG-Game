import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { GameService } from '@app/services/game/game.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BONUS_VALUE, COMBAT_TIMEOUT_SEC, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { MakeChoiceOptions } from '@common/interfaces/combat/make-choice-options.interface';
import { StartCombatOptions } from '@common/interfaces/combat/start-combat-options.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Injectable } from '@nestjs/common';

@Injectable()
export class CombatService {
    private combats: Map<string, Combat> = new Map();

    constructor(
        private readonly gameService: GameService,
        private readonly combatTimerService: CombatTimerService,
        private readonly combatStateService: CombatStateService,
        private readonly roomsService: RoomsService,
    ) {}

    startCombat(options: StartCombatOptions) {
        const { roomId, combatRoomId, attacker, defender, board, onCombatEnd } = options;

        attacker.isOnIce = this.gameService.isPlayerOnIce(attacker.player, board);
        defender.isOnIce = this.gameService.isPlayerOnIce(defender.player, board);

        const combat: Combat = { roomId, combatRoomId, attacker, defender, isFinished: false, winner: null };
        this.combats.set(combatRoomId, combat);

        const attackerIsBot = attacker.player.isVirtual;
        const defenderIsBot = defender.player.isVirtual;

        if (attackerIsBot && defenderIsBot) {
            attacker.choice = this.autoAssignChoice(attacker.player);
            defender.choice = this.autoAssignChoice(defender.player);

            let report: CombatRoundReport;

            while (!combat.isFinished) {
                attacker.choice = this.autoAssignChoice(attacker.player);
                defender.choice = this.autoAssignChoice(defender.player);
                report = this.resolveCombat(combat);
            }

            onCombatEnd(combat, report);

            return combat;
        }

        this.startCombatTimer(combatRoomId, onCombatEnd);
        return combat;
    }


    getCombat(combatRoomId: string) {
        return this.combats.get(combatRoomId);
    }

    makeChoice(options: MakeChoiceOptions): void {
        const { combatRoomId, playerName, choice, onCombatEnd } = options;
        const combat = this.combats.get(combatRoomId);
        if (!combat || combat.isFinished) return;

        const attacker = combat.attacker;
        const defender = combat.defender;

        if (attacker.player.character.characterName === playerName) {
            attacker.choice = choice;
        } else if (defender.player.character.characterName === playerName) {
            defender.choice = choice;
        }

        if (attacker.player.isVirtual && !attacker.choice) {
            attacker.choice = this.autoAssignChoice(attacker.player);
        }

        if (defender.player.isVirtual && !defender.choice) {
            defender.choice = this.autoAssignChoice(defender.player);
        }

        if (attacker.choice && defender.choice) {
            const report = this.resolveCombat(combat);
            this.stopCombatTimer(combatRoomId);
            onCombatEnd(combat, report);
        }
    }

    forceEndCombatOnAbandon(playerName: string, roomId: string) {
        const combat = Array.from(this.combats.values()).find(
            (combatInstance) =>
                combatInstance.roomId === roomId &&
                !combatInstance.isFinished &&
                (combatInstance.attacker.player.character.characterName === playerName ||
                    combatInstance.defender.player.character.characterName === playerName));

        if (!combat) return null;
        const attackerName = combat.attacker.player.character.characterName;
        const winner =
            attackerName === playerName
                ? combat.defender.player
                : combat.attacker.player;

        combat.winner = winner;
        combat.isFinished = true;

        this.combatTimerService.stopCombatTimer(combat.combatRoomId);

        this.combatStateService.incrementWins(roomId, winner);

        return combat;
    }

    private resolveCombat(combat: Combat) {
        const { attacker, defender } = combat;

        const attackerAttack = this.calculateScore(attacker, 'attack', combat.roomId);
        const attackerDefense = this.calculateScore(attacker, 'defense', combat.roomId);
        const defenderAttack = this.calculateScore(defender, 'attack', combat.roomId);
        const defenderDefense = this.calculateScore(defender, 'defense', combat.roomId);

        const damageToDefender = Math.max(attackerAttack.score - defenderDefense.score, 0);
        const damageToAttacker = Math.max(defenderAttack.score - attackerDefense.score, 0);

        attacker.player.nLifePoints = Math.max(attacker.player.nLifePoints - damageToAttacker, 0);
        defender.player.nLifePoints = Math.max(defender.player.nLifePoints - damageToDefender, 0);

        this.determineWinner(combat);

        attacker.choice = undefined;
        defender.choice = undefined;

        return {
            attackerName: attacker.player.character.characterName,
            defenderName: defender.player.character.characterName,
            damageToAttacker,
            damageToDefender,
            attackerAttackRoll: attackerAttack.roll,
            attackerDefenseRoll: attackerDefense.roll,
            defenderAttackRoll: defenderAttack.roll,
            defenderDefenseRoll: defenderDefense.roll
        };
    }

    private calculateScore(player: CombatPlayer, type: 'attack' | 'defense', roomId: string) {
        const bonusAttr = type === 'attack' ? AttributeEnum.Attack : AttributeEnum.Defense;
        const diceFaces = player.player.character.diceBonus === bonusAttr ? BONUS_VALUE : DEFAULT_VALUE;
        const game = this.roomsService.findGameByRoomId(roomId);
        const debugMode = game?.isDebug ?? false;

        let roll = 1;

        if (debugMode) {
            roll = type === 'attack' ? diceFaces : 1;
        } else {
            roll = Math.floor(Math.random() * diceFaces) + 1;
        }

        let score = DEFAULT_VALUE + roll;

        if (
            (type === 'attack' && player.choice === CombatChoice.Attack) ||
            (type === 'defense' && player.choice === CombatChoice.Defense)
        )
            score += 2;

        if (player.isOnIce) score -= 2;
        score += this.gameService.getPlayerCombatBonus(game, player);

        return { score: Math.max(score, 0), roll };
    }

    private determineWinner(combat: Combat) {
        const { attacker, defender } = combat;

        if (attacker.player.nLifePoints <= 0 && defender.player.nLifePoints > 0) {
            combat.winner = defender.player;
            this.combatStateService.incrementWins(combat.roomId, defender.player);
        } else if (defender.player.nLifePoints <= 0 && attacker.player.nLifePoints > 0) {
            combat.winner = attacker.player;
            this.combatStateService.incrementWins(combat.roomId, attacker.player);
        } else if (attacker.player.nLifePoints <= 0 && defender.player.nLifePoints <= 0) {
            combat.winner = null;
        } else {
            combat.winner = null;
            combat.isFinished = false;
            return;
        }
        combat.isFinished = true;
    }

    private autoAssignChoice(player: Player) {
        const virtualPlayer = player as VirtualPlayer;
        const profile = virtualPlayer.profile;

        if (profile === ProfileType.Aggressive) {
            return CombatChoice.Attack;
        }
        if (profile === ProfileType.Defensive) {
            return CombatChoice.Defense;
        }

        return CombatChoice.Defense;
    }


    private startCombatTimer(
        combatRoomId: string,
        onCombatEnd: (combat: Combat, report?: CombatRoundReport) => void
    ) {
        this.stopCombatTimer(combatRoomId);
        this.combatTimerService.startCombatTimer(combatRoomId, COMBAT_TIMEOUT_SEC, () => {
            const combat = this.combats.get(combatRoomId);
            if (combat && !combat.isFinished) onCombatEnd(combat, this.resolveCombat(combat));
        });
    }

    private stopCombatTimer(combatRoomId: string) {
        this.combatTimerService.stopCombatTimer(combatRoomId);
    }
}
