import { CombatGateway } from '@app/gateway/combat/combat.gateway';
import { CombatTimerModule } from '@app/modules/combat-timer/combat-timer.module';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { TimerModule } from '@app/modules/timer/timer.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { CombatStateService } from '@app/services/combat-state/combat-state.service';
import { CombatService } from '@app/services/combat/combat.service';
import { Module, forwardRef } from '@nestjs/common';

@Module({
    imports: [
        TimerModule,
        CombatTimerModule,
        forwardRef(() => GameModule),
        RoomsModule,
        UserStatisticsModule,
    ],
    providers: [CombatGateway, CombatService, CombatStateService,CombatCoordinatorService],
    exports: [CombatService, CombatGateway, CombatStateService],
})
export class CombatModule {}
