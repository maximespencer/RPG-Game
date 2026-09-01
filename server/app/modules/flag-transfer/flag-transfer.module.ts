import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { Module } from '@nestjs/common';

@Module({
    providers: [FlagTransferService],
    exports: [FlagTransferService],
})
export class FlagTransferModule {}
