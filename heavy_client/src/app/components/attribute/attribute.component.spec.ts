import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Dice, DiceType } from '@app/enums/dice.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { AttributeEnum, BonusPlus2, DiceBonus } from '@common/enums/attribute.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { AttributeComponent } from './attribute.component';
import SpyObj = jasmine.SpyObj;

const LIFE_VALUE = 6;
const SPEED_VALUE = 5;
const ATTACK_ATTRIBUTE = 10;
const DEFENSE_ATTRIBUTE = 8;

describe('AttributeComponent', () => {
    let component: AttributeComponent;
    let fixture: ComponentFixture<AttributeComponent>;
    let attributeServiceSpy: SpyObj<AttributeService>;

    beforeEach(async () => {
        attributeServiceSpy = jasmine.createSpyObj('AttributeService', [
            'getLifeAttribute',
            'getSpeedAttribute',
            'getDiceAttack',
            'getDiceDefense',
            'getAttackAttribute',
            'getDefenseAttribute',
        ]);

        await TestBed.configureTestingModule({
            imports: [AttributeComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        TestBed.overrideProvider(AttributeService, {
            useValue: attributeServiceSpy,
        });

        fixture = TestBed.createComponent(AttributeComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should emit bonusPlus2Change when onBonusPlus2Change is called', () => {
        spyOn(component.bonusPlus2Change, 'emit');
        const value: BonusPlus2 = AttributeEnum.Life;
        component.onBonusPlus2Change(value);
        expect(component.bonusPlus2).toEqual(value);
        expect(component.bonusPlus2Change.emit).toHaveBeenCalledWith(value);
    });

    it('should emit diceBonusChange when onDiceBonusChange is called', () => {
        spyOn(component.diceBonusChange, 'emit');
        const value: DiceBonus = AttributeEnum.Attack;
        component.onDiceBonusChange(value);
        expect(component.diceBonus).toEqual(value);
        expect(component.diceBonusChange.emit).toHaveBeenCalledWith(value);
    });

    it('should call getLifeAttribute and getSpeedAttribute from AttributeService on ngOnChanges', () => {
        const bonus: BonusPlus2 = AttributeEnum.Life;
        attributeServiceSpy.getLifeAttribute.and.returnValue(LIFE_VALUE);
        attributeServiceSpy.getSpeedAttribute.and.returnValue(SPEED_VALUE);
        component.bonusPlus2 = bonus;
        component.ngOnChanges();
        expect(attributeServiceSpy.getLifeAttribute).toHaveBeenCalledWith(bonus);
        expect(attributeServiceSpy.getSpeedAttribute).toHaveBeenCalledWith(bonus);
        expect(component.lifeValue).toBe(LIFE_VALUE);
        expect(component.speedValue).toBe(SPEED_VALUE);
    });

    it('should call getAttackAttribute from AttributeService when attack is accessed', () => {
        attributeServiceSpy.getAttackAttribute.and.returnValue(ATTACK_ATTRIBUTE);
        const value = component.attack;
        expect(attributeServiceSpy.getAttackAttribute).toHaveBeenCalled();
        expect(value).toBe(ATTACK_ATTRIBUTE);
    });

    it('should call getDefenseAttribute from AttributeService when defense is accessed', () => {
        attributeServiceSpy.getDefenseAttribute.and.returnValue(DEFENSE_ATTRIBUTE);
        const value = component.defense;
        expect(attributeServiceSpy.getDefenseAttribute).toHaveBeenCalled();
        expect(value).toBe(DEFENSE_ATTRIBUTE);
    });

    it('should call getDiceAttack from AttributeService when diceAttack is accessed', () => {
        const diceBonus: DiceBonus = AttributeEnum.Attack;
        component.diceBonus = diceBonus;
        attributeServiceSpy.getDiceAttack.and.returnValue(Dice.Dice4);
        const value = component.diceAttack;
        expect(attributeServiceSpy.getDiceAttack).toHaveBeenCalledWith(diceBonus);
        expect(value).toBe(Dice.Dice4);
    });

    it('should call getDiceDefense from AttributeService when diceDefense is accessed', () => {
        const diceAttack: DiceType = Dice.Dice4;
        spyOnProperty(component, 'diceAttack', 'get').and.returnValue(diceAttack);
        attributeServiceSpy.getDiceDefense.and.returnValue(Dice.Dice4);
        const value = component.diceDefense;
        expect(attributeServiceSpy.getDiceDefense).toHaveBeenCalledWith(diceAttack);
        expect(value).toBe(Dice.Dice4);
    });

    it('should handle ngOnChanges when bonusPlus2 is undefined', () => {
        attributeServiceSpy.getLifeAttribute.and.returnValue(undefined as unknown as number);
        attributeServiceSpy.getSpeedAttribute.and.returnValue(undefined as unknown as number);
        component.bonusPlus2 = undefined;
        component.ngOnChanges();
        expect(attributeServiceSpy.getLifeAttribute).toHaveBeenCalledWith(undefined);
        expect(attributeServiceSpy.getSpeedAttribute).toHaveBeenCalledWith(undefined);
        expect(component.lifeValue).toBeUndefined();
        expect(component.speedValue).toBeUndefined();
    });

    it('should handle diceDefense when diceAttack is undefined', () => {
        spyOnProperty(component, 'diceAttack', 'get').and.returnValue(undefined);
        attributeServiceSpy.getDiceDefense.and.returnValue(undefined);
        const value = component.diceDefense;
        expect(attributeServiceSpy.getDiceDefense).toHaveBeenCalledWith(undefined);
        expect(value).toBeUndefined();
    });
});
