import { UserId } from '@app/decorators/user-id.decorator';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { PurchaseItemDto, WalletSnapshotDto } from '@app/model/dto/wallet/wallet.dto';
import { WalletService } from '@app/services/wallet/wallet.service';
import { WalletSnapshot } from '@common/interfaces/wallet/wallet.interface';
import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiConflictResponse, ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';

@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Jeton de session Supabase manquant ou invalide' })
@UseGuards(SupabaseAuthGuard)
@Controller('wallet')
export class WalletController {
    constructor(private readonly walletService: WalletService) {}

    @ApiOkResponse({ type: WalletSnapshotDto })
    @Get()
    getWallet(@UserId() userId: string): Promise<WalletSnapshot> {
        return this.walletService.getWallet(userId);
    }

    @ApiCreatedResponse({ type: WalletSnapshotDto })
    @ApiNotFoundResponse({ description: 'Élément introuvable dans la boutique' })
    @ApiConflictResponse({ description: 'Solde insuffisant ou élément déjà possédé' })
    @Post('purchases')
    purchase(@UserId() userId: string, @Body() body: PurchaseItemDto): Promise<WalletSnapshot> {
        return this.walletService.purchase(userId, body.itemId);
    }
}
