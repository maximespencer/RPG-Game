import { ActionGateway } from '@app/gateway/action/action.gateway';
import { FlagTransferModule } from '@app/modules/flag-transfer/flag-transfer.module';
import { GameModule } from '@app/modules/game/game.module';
import { RoomsModule } from '@app/modules/rooms/rooms.module';
import { ActionService } from '@app/services/action/action.service';
import { InteractionService } from '@app/services/interaction/interaction.service';
import { Module } from '@nestjs/common';

@Module({
  imports: [RoomsModule, FlagTransferModule, GameModule],
  providers: [ActionGateway, ActionService, InteractionService],
  exports: [InteractionService],
})
export class ActionModule {}
