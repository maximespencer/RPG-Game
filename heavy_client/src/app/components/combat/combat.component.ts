import { CommonModule } from '@angular/common';
import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { Component, ElementRef, EventEmitter, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { CombatTimerComponent } from '@app/components/combat-timer/combat-timer.component';
import { CombatMessages } from '@app/enums/combat-messages.enum';
import { CombatService } from '@app/services/combat/combat.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { GameSocketService } from '@app/services/game-sockets/game-socket.service';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { POPUP_TIMEOUT } from '@common/constants/time.consts';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { Player } from '@common/interfaces/player.interface';
import { Subscription } from 'rxjs';

function format(msg: string, vars: Record<string, string> = {}): string {
  return msg.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? '');
}

@Component({
  selector: 'app-combat',
  standalone: true,
  imports: [CommonModule, CombatTimerComponent, NameColorPipe],
  templateUrl: './combat.component.html',
  styleUrls: ['./combat.component.scss']
})
export class CombatComponent implements OnInit, OnDestroy {
  @Output() protected gameOverEvent = new EventEmitter<{ winner: string }>();
  @ViewChild('combatLogContainer') protected combatLogContainer!: ElementRef<HTMLDivElement>;

  protected player1!: Player;
  protected player2!: Player;
  protected player1HP = 0;
  protected player2HP = 0;
  protected player1MaxHP = 0;
  protected player2MaxHP = 0;

  protected isPopupVisible = false;
  protected combatLog: string[] = [];
  protected selectedAction: 'atk' | 'def' | null = null;
  protected choiceSubmitted = false;
  protected combatRoomId!: string;

  protected isResultPopupVisible = false;
  protected combatResultMessage: string | null = null;
  protected actionsDisabled = false;

  private myPlayer!: Player;
  private subscriptions: Subscription[] = [];

  constructor(
    private readonly combatSocketService: CombatSocketService,
    private readonly gameSocketService: GameSocketService,
    private readonly gameCoordinator: GameCoordinatorService,
    private readonly combatService: CombatService
  ) {}

  ngOnInit() {
    this.myPlayer = this.gameCoordinator.myPlayer;
    this.setupCombatSubscriptions();
  }

  ngOnDestroy() {
    this.cleanupSubscriptions();
  }

  protected selectAction(action: 'atk' | 'def') {
    if (!this.combatRoomId || this.choiceSubmitted) return;

    this.selectedAction = action;
    this.choiceSubmitted = true;

    const myName = this.getPlayerName(this.myPlayer);
    const choice = action === 'atk' ? CombatChoice.Attack : CombatChoice.Defense;

    this.combatSocketService.makeChoice(this.combatRoomId, myName, choice);
    this.addLog(CombatMessages.AwaitingOpponent);
  }

  private setupCombatSubscriptions() {
    this.subscriptions.push(
      this.combatSocketService.onCombatStarted().subscribe((combat) => {
        this.combatService.updateCombatState(combat);
        if (!this.isMyCombat(combat)) return;
        this.startCombat(combat);
      }),

      this.combatSocketService.onCombatRoundReport().subscribe(({ combat, report }) => {
        if (!this.isMyCombat(combat)) return;
        this.handleRoundReport(report);
        this.updateCombatState(combat);
        this.resetActionState();
      }),

      this.combatSocketService.onNewRound().subscribe((combat) => {
        if (!this.isMyCombat(combat)) return;
        this.startNewRound();
      }),

      this.combatSocketService.onCombatEnded().subscribe(({ combat, winner, board, players }) => {
        this.gameCoordinator.updateAfterCombat(board, players);
        this.combatService.updateCombatState(null);
        if (!this.isMyCombat(combat)) return;
        this.endCombat(combat, winner);
      }),

      this.combatSocketService.onCombatTimerTick().subscribe(({ remaining }) => {
        if (!this.isPopupVisible) return;

        if (remaining <= 0) {
          this.actionsDisabled = true;
          this.choiceSubmitted = true;
        }
      }),

      this.gameSocketService.onGameOver().subscribe((data) => {
        this.combatService.updateCombatState(null);
        this.handleGameOver(data);
      })
    );
  }

  private startCombat(combat: Combat) {
    this.isPopupVisible = true;
    this.initCombatState(combat);
    this.combatLog = [];

    const attacker = this.getPlayerName(combat.attacker.player);
    const defender = this.getPlayerName(combat.defender.player);

    this.addLog(format(CombatMessages.NewCombat, { attacker, defender }));
  }

  private startNewRound() {
    this.addLog(CombatMessages.Separator);
    this.addLog(CombatMessages.ChoosePosture);
  }

  private handleRoundReport(report: CombatRoundReport) {
    this.addLog(format(CombatMessages.DamageToDefender, {
      attacker: report.attackerName,
      defender: report.defenderName,
      damage: report.damageToDefender.toString()
    }));

    this.addLog(format(CombatMessages.DamageToAttacker, {
      defender: report.defenderName,
      attacker: report.attackerName,
      damage: report.damageToAttacker.toString()
    }));
  }

  private showResultPopup(message: string) {
    this.combatResultMessage = message;
    this.isResultPopupVisible = true;
  }

  protected closeResultPopup() {
    this.isResultPopupVisible = false;
    this.combatResultMessage = null;
  }

  private endCombat(combat: Combat, winner: Player | null) {
    const myName = this.getPlayerName(this.myPlayer);
    const winnerName = this.getPlayerName(winner);

    let message = '';

    if (!winner) {
      message = CombatMessages.Draw;
    } else if (winnerName === myName) {
      message = CombatMessages.YouWin;
    } else {
      message = format(CombatMessages.YouLose, { winner: winnerName });
    }

    // Close the combat interface before displaying its result so the two
    // overlays are never rendered in parallel.
    this.closePopup();
    this.showResultPopup(message);

    setTimeout(() => {
      this.closeResultPopup();

      if (this.gameCoordinator.currPlayer?.isVirtual) {
        return;
      }

      const currentPlayerName = this.getPlayerName(this.gameCoordinator.currPlayer);

      if (winner && winnerName === currentPlayerName) {
        this.combatSocketService.closePopup(this.gameCoordinator.roomId);
      } else if (this.gameCoordinator.isMyTurn) {
        this.gameCoordinator.stopTurn();
      }
    }, TIMEOUT_DURATION);
  }

  private handleGameOver(data: { winner: string }) {
    this.addLog(CombatMessages.GameOver);
    this.addLog(format(CombatMessages.GameOverLose, { winner: data.winner }));

    setTimeout(() => {
      this.closePopup();
      this.gameOverEvent.emit({ winner: data.winner });
    }, POPUP_TIMEOUT);
  }

  private resetActionState() {
    this.selectedAction = null;
    this.choiceSubmitted = false;
    this.actionsDisabled = false;
  }

  private initCombatState(combat: Combat) {
    this.player1 = structuredClone(combat.attacker.player);
    this.player2 = structuredClone(combat.defender.player);
    this.player1MaxHP = this.getMaxLifePoints(combat.attacker);
    this.player2MaxHP = this.getMaxLifePoints(combat.defender);
    this.player1HP = combat.attacker.player.nLifePoints;
    this.player2HP = combat.defender.player.nLifePoints;
    this.combatRoomId = combat.combatRoomId;
  }

  private updateCombatState(combat: Combat) {
    this.player1HP = combat.attacker.player.nLifePoints;
    this.player2HP = combat.defender.player.nLifePoints;
  }

  private isMyCombat(combat: Combat): boolean {
    const myPlayer = this.getPlayerName(this.myPlayer);
    const attacker = this.getPlayerName(combat.attacker.player);
    const defender = this.getPlayerName(combat.defender.player);
    return attacker === myPlayer || defender === myPlayer;
  }

  private getMaxLifePoints(combatPlayer: CombatPlayer): number {
    const bonus = combatPlayer.player.character.bonusPlus2;
    return bonus === AttributeEnum.Life ? BONUS_VALUE : DEFAULT_VALUE;
  }

  private addLog(message: string) {
    this.combatLog.push(message);
    this.scrollCombatLogToBottom();
  }

  private scrollCombatLogToBottom() {
    setTimeout(() => {
      const element = this.combatLogContainer?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }

  private cleanupSubscriptions() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
  }

  private closePopup() {
    this.isPopupVisible = false;
    this.combatLog = [];
    this.resetActionState();
  }

  private getPlayerName(player?: Player | null): string {
    return player?.character.characterName ?? '';
  }
}
