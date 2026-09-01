import { Injectable } from '@angular/core';
import { ATTRIBUTES_DEFAULT_VALUE, BONUS_ATTRIBUTE_VALUE } from '@app/consts/character-consts';
import { Dice, DiceType } from '@app/enums/dice.enum';
import { AttributeEnum, BonusPlus2, DiceBonus } from '@common/enums/attribute.enum';


@Injectable({
  providedIn: 'root'
})
export class AttributeService {


  readonly attributes: Record<AttributeEnum, number> = {
    [AttributeEnum.Life]: ATTRIBUTES_DEFAULT_VALUE,
    [AttributeEnum.Attack]: ATTRIBUTES_DEFAULT_VALUE,
    [AttributeEnum.Speed]: ATTRIBUTES_DEFAULT_VALUE,
    [AttributeEnum.Defense]: ATTRIBUTES_DEFAULT_VALUE
  };

  getLifeAttribute(bonus: BonusPlus2): number {
    return this.attributes[AttributeEnum.Life] + (bonus === AttributeEnum.Life ? BONUS_ATTRIBUTE_VALUE : 0);
  }

  getSpeedAttribute(bonus: BonusPlus2): number {
    return this.attributes[AttributeEnum.Speed] + (bonus === AttributeEnum.Speed ? BONUS_ATTRIBUTE_VALUE : 0);
  }

  getAttackAttribute(): number {
    return this.attributes[AttributeEnum.Attack];
  }

  getDefenseAttribute(): number {
    return this.attributes[AttributeEnum.Defense];
  }

  getDiceAttack(bonus?: DiceBonus): DiceType | undefined {
    if (bonus === AttributeEnum.Attack) return Dice.Dice6;
    if (bonus === AttributeEnum.Defense) return Dice.Dice4;
    return null;
  }

  getDiceDefense(diceAttack?: DiceType): DiceType | undefined {
    if (!diceAttack) return null;
    return diceAttack === Dice.Dice6 ? Dice.Dice4 : Dice.Dice6;
  }

}
