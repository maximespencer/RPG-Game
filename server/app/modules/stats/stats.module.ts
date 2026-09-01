import { StatsGateway } from '@app/gateway/stats/stats.gateway';
import { StatsHandlerService } from '@app/services/stats-handler/stats-handler.service';
import { StatsStateService } from '@app/services/stats-state/stats-state.service';
import { Module } from '@nestjs/common';

@Module({
    imports: [],
    providers: [StatsGateway, StatsHandlerService, StatsStateService],
    exports: [StatsHandlerService, StatsStateService],
})
export class StatsModule {}
