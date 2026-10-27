import { WalletSnapshot } from '@common/interfaces/wallet/wallet.interface';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class WalletSnapshotDto implements WalletSnapshot {
    @ApiProperty({ example: 100 })
    balance: number;

    @ApiProperty({ type: String, isArray: true, example: ['game-avatar-nebula'] })
    ownedItemIds: string[];
}

export class PurchaseItemDto {
    @ApiProperty({ example: 'game-avatar-nebula' })
    @IsString()
    @MinLength(1)
    itemId: string;
}
