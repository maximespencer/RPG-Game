export enum AttributeEnum {
  Life = 'life',
  Attack = 'attack',
  Speed = 'speed',
  Defense = 'defense'
}

export type BonusPlus2 = AttributeEnum.Life | AttributeEnum.Speed | undefined;
export type DiceBonus = AttributeEnum.Attack | AttributeEnum.Defense | undefined;
