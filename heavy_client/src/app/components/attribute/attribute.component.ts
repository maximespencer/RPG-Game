import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DiceType } from '@app/enums/dice.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { AttributeEnum, BonusPlus2, DiceBonus } from '@common/enums/attribute.enum';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-attribute',
    imports: [MatIconModule, TranslatePipe],
    templateUrl: './attribute.component.html',
    styleUrls: ['./attribute.component.scss'],
})
export class AttributeComponent implements OnChanges {
    constructor(private readonly attributeService: AttributeService) {}

    @Input() bonusPlus2?: BonusPlus2;
    @Input() diceBonus?: DiceBonus;

    @Output() bonusPlus2Change = new EventEmitter<BonusPlus2>();
    @Output() diceBonusChange = new EventEmitter<DiceBonus>();

    readonly attributeEnum = AttributeEnum;
    lifeValue: number;
    speedValue: number;

    ngOnChanges(): void {
        this.lifeValue = this.attributeService.getLifeAttribute(this.bonusPlus2);
        this.speedValue = this.attributeService.getSpeedAttribute(this.bonusPlus2);
    }

    get attack(): number {
        return this.attributeService.getAttackAttribute();
    }

    get defense(): number {
        return this.attributeService.getDefenseAttribute();
    }

    get diceDefense(): DiceType | undefined {
        return this.attributeService.getDiceDefense(this.diceAttack);
    }

    get diceAttack(): DiceType | undefined {
        return this.attributeService.getDiceAttack(this.diceBonus);
    }

    onBonusPlus2Change(value: BonusPlus2): void {
        this.bonusPlus2 = value;
        this.bonusPlus2Change.emit(value);
    }

    onDiceBonusChange(value: DiceBonus): void {
        this.diceBonus = value;
        this.diceBonusChange.emit(value);
    }
}
