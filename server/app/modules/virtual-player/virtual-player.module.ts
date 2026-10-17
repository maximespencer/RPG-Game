import { VirtualPlayerGateway } from '@app/gateway/virtual-player/virtual-player.gateway';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { UserStatisticsModule } from '@app/modules/user-statistics/user-statistics.module';
import { AggressiveVirtualPlayerService } from '@app/services/aggressive-virtual-player/aggressive-virtual-player.service';
import { DefensiveVirtualPlayerService } from '@app/services/defensive-virtual-player/defensive-virtual-player.service';
import { GameAiService } from '@app/services/game-ai/game-ai.service';
import { VirtualPlayerMovementService } from '@app/services/virtual-player-movement/virtual-player-movement.service';
import { MovementHelperService } from '@app/services/virtual-player-services/movement-helper/movement-helper.service';
import { MovementSimulationService } from '@app/services/virtual-player-services/movement-simulation/movement-simulation.service';
import { PathFinderService } from '@app/services/virtual-player-services/path-finder/path-finder.service';
import { VirtualPlayerTurnService } from '@app/services/virtual-player-turn/virtual-player-turn.service';
import { VirtualPlayerUtilitiesService } from '@app/services/virtual-player-utilities/virtual-player-utilities.service';
import { VirtualPlayerService } from '@app/services/virtual-player/virtual-player.service';
import { forwardRef, Module } from '@nestjs/common';

@Module({
    imports: [RoomsModule, UserStatisticsModule, forwardRef(() => GameModule)],
    providers: [
        VirtualPlayerService,
        VirtualPlayerMovementService,
        VirtualPlayerUtilitiesService,
        AggressiveVirtualPlayerService,
        DefensiveVirtualPlayerService,
        GameAiService,
        VirtualPlayerTurnService,
        VirtualPlayerGateway,
        MovementHelperService,
        PathFinderService,
        MovementSimulationService,
    ],
    exports: [
        VirtualPlayerService,
        GameAiService,
        VirtualPlayerUtilitiesService,
        VirtualPlayerTurnService,
        VirtualPlayerMovementService,
    ],
})
export class VirtualPlayerModule {}
