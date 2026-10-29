import { GameGateway } from '@app/gateway/game/game.gateway';
import { AuthModule } from '@app/modules/auth/auth.module';
import { CombatModule } from '@app/modules/combat/combat.module';
import { FlagTransferModule } from '@app/modules/flag-transfer/flag-transfer.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { SocketManagerModule } from '@app/modules/socket-manager/socket-manager.module';
import { TimerModule } from '@app/modules/timer/timer.module';
import { TurnModule } from '@app/modules/turn/turn.module';
import { VirtualPlayerModule } from '@app/modules/virtual-player/virtual-player.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { WalletModule } from '@app/modules/wallet/wallet.module';
import { CombatCoordinatorService } from '@app/services/combat-coordinator/combat-coordinator.service';
import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { DropInDropOutService } from '@app/services/drop-in-drop-out/drop-in-drop-out.service';
import { GameService } from '@app/services/game/game.service';
import { Module, forwardRef } from '@nestjs/common';

@Module({
    imports: [
        AuthModule,
        forwardRef(() => TurnModule),
        forwardRef(() => CombatModule),
        RoomsModule,
        SocketManagerModule,
        VirtualPlayerModule,
        FlagTransferModule,
        TimerModule,
        UserStatisticsModule,
        WalletModule,
    ],
    providers: [GameGateway, GameService, CombatCoordinatorService, CombatTimerService, DropInDropOutService],
    exports: [GameService, GameGateway],
})
export class GameModule {}
