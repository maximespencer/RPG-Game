import { TestBed } from '@angular/core/testing';
import { Dice } from '@app/enums/dice.enum';
import { AttributeEnum, BonusPlus2, DiceBonus } from '@common/enums/attribute.enum';
import { AttributeService } from './attribute.service';

const BONUS_VALUE = 6;
const VALUE = 4;


describe('AttributeService', () => {
  let service: AttributeService;
  let bonusPlus2: BonusPlus2;
  let diceBonus: DiceBonus;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [AttributeService] });
    service = TestBed.inject(AttributeService);

  });


  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return base attack attribute', () => {
    expect(service.getAttackAttribute()).toBe(VALUE);
  });

  it('should return base defense attribute', () => {
    expect(service.getDefenseAttribute()).toBe(VALUE);
  });
  it('should return life attribute without bonus', () => {
    bonusPlus2 = AttributeEnum.Speed;
    const res = service.getLifeAttribute(bonusPlus2);
    expect(res).toBe(VALUE);
  });

  it('should return health attribute with +2 bonus applied', () => {
    bonusPlus2 = AttributeEnum.Life;
    const res = service.getLifeAttribute(bonusPlus2);
    expect(res).toBe(BONUS_VALUE);
  });

  it('should return base speed attribute without bonus', () => {
    bonusPlus2 = AttributeEnum.Life;
    const res = service.getSpeedAttribute(bonusPlus2);
    expect(res).toBe(VALUE);
  });

  it('should return speed attribute with +2 bonus applied', () => {
    bonusPlus2 = AttributeEnum.Speed;
    const res = service.getSpeedAttribute(bonusPlus2);
    expect(res).toBe(BONUS_VALUE);
  });

  it('should assign D6 to attack when chosen', () => {
    diceBonus = AttributeEnum.Attack;
    const res = service.getDiceAttack(diceBonus);
    expect(res).toBe(Dice.Dice6);
  });

  it('should assign D4 to attack when defense has D6', () => {
    diceBonus = AttributeEnum.Defense;
    const res = service.getDiceAttack(diceBonus);
    expect(res).toBe(Dice.Dice4);
  });

  it('should return null when setting attack dice with invalid bonus', () => {
    const res = service.getDiceAttack('invalid' as DiceBonus);
    expect(res).toBeNull();
  });

  it('should return null when setting defense dice with null attack', () => {
    const res = service.getDiceDefense(null);
    expect(res).toBeNull();
  });

  it('should return D4 when attack dice is D6', () => {
    const res = service.getDiceDefense(Dice.Dice6);
    expect(res).toBe(Dice.Dice4);
  });

  it('should return D6 when attack dice is D4', () => {
    const res = service.getDiceDefense(Dice.Dice4);
    expect(res).toBe(Dice.Dice6);
  });

});
