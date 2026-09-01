import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { Module } from '@nestjs/common';

@Module({
    providers: [CombatTimerService],
    exports: [CombatTimerService],
})
export class CombatTimerModule {}
