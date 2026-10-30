import { Component, Input, OnChanges } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ICE_MALUS } from '@app/consts/consts';
import { Dice, DiceType } from '@app/enums/dice.enum';
import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { TileType } from '@common/enums/tile-type.enum';
import { Player } from '@common/interfaces/player.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-character-info',
  imports: [MatIconModule, NameColorPipe, TranslatePipe],
  templateUrl: './character-info.component.html',
  styleUrl: './character-info.component.scss'
})
export class CharacterInfoComponent implements OnChanges {
  @Input() player!: Player;

  protected playerMaxHP!: number;
  protected attackDice!: DiceType;
  protected defenseDice!: DiceType;

  constructor(
    private readonly attributeService: AttributeService,
    private readonly tileService: TileService,
    private readonly gameCoordinator: GameCoordinatorService,
  ) {}

  ngOnChanges(): void {
    if (!this.player || !this.player.character) {
      return;
    }
    const { bonusPlus2, diceBonus } = this.player.character;

    this.playerMaxHP = this.attributeService.getLifeAttribute(bonusPlus2);

    this.attackDice = this.attributeService.getDiceAttack(diceBonus) ?? Dice.Dice6;
    this.defenseDice = this.attributeService.getDiceDefense(this.attackDice) ?? Dice.Dice4;
  }

  private applyIceMalus(baseValue: number): number {
    const myPlayerPosition = this.player.position;
    const tiles = this.gameCoordinator.board.tiles;

    if (myPlayerPosition) {
      const playerTile = this.tileService.getTileFromPosition(myPlayerPosition, tiles);
      if (playerTile?.type === TileType.Ice) {
        return baseValue - ICE_MALUS;
      }
    }

    return baseValue;
  }

  protected get attackValue(): number {
    return this.computeAttributeValue(true);
  }

  protected get defenseValue(): number {
    return this.computeAttributeValue(false);
  }

  private computeAttributeValue(isAttack: boolean): number {
    const baseAttribute = isAttack
      ? this.attributeService.getAttackAttribute()
      : this.attributeService.getDefenseAttribute();

    return this.applyIceMalus(baseAttribute);
  }

  protected get playerHp(): number {
    return this.gameCoordinator.myPlayer.nLifePoints;
  }

  protected get playerWins(): number {
    return this.gameCoordinator.myPlayer.nWins;
  }

  protected get nActions(): number {
    return this.gameCoordinator.nActionsRemaining;
  }

  protected get nMoves(): number {
    return this.gameCoordinator.nMovesRemaining;
  }
  protected get playerMaxMovement(): number {
    return this.gameCoordinator.maxMoves;
  }
  protected get nBonusMovesRemaining(): number {
    return this.gameCoordinator.bonusMoves;
  }
}
