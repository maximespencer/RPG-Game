import { SupabaseAdminService } from '@app/services/supabase-admin/supabase-admin.service';
import { MAX_WALLET_BALANCE } from '@common/constants/wallet.consts';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { WalletSnapshot } from '@common/interfaces/wallet/wallet.interface';
import { Injectable, InternalServerErrorException } from '@nestjs/common';

/* eslint-disable @typescript-eslint/naming-convention -- Supabase returns database column names verbatim */
interface WalletRow {
    user_id: string;
    balance: number | string;
}

interface OwnedItemRow {
    item_id: string;
}
/* eslint-enable @typescript-eslint/naming-convention */

export type PurchaseResult = { kind: 'purchased'; balance: number } | { kind: WalletErrorCode.InsufficientFunds | WalletErrorCode.ItemAlreadyOwned };

export type SpendResult = { kind: 'spent'; balance: number } | { kind: WalletErrorCode.InsufficientFunds };

const PURCHASE_REFUSALS = [WalletErrorCode.InsufficientFunds, WalletErrorCode.ItemAlreadyOwned] as const;

@Injectable()
export class WalletRepository {
    constructor(private readonly supabaseAdmin: SupabaseAdminService) {}

    async getWallet(userId: string, startingBalance: number): Promise<WalletSnapshot> {
        const [balanceResult, itemsResult] = await Promise.all([
            // eslint-disable-next-line @typescript-eslint/naming-convention -- Postgres RPC parameter names
            this.supabaseAdmin.client.rpc('ensure_wallet', { p_user_id: userId, p_starting_balance: startingBalance }),
            this.supabaseAdmin.client.from('user_owned_items').select('item_id').eq('user_id', userId),
        ]);

        if (balanceResult.error || itemsResult.error) {
            throw new InternalServerErrorException('Impossible de récupérer le portefeuille');
        }

        return {
            balance: Number(balanceResult.data),
            ownedItemIds: ((itemsResult.data ?? []) as OwnedItemRow[]).map((row) => row.item_id),
        };
    }

    async purchaseItem(userId: string, itemId: string, price: number, startingBalance: number): Promise<PurchaseResult> {
        const { data, error } = await this.supabaseAdmin.client.rpc('purchase_item', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_user_id: userId,
            p_item_id: itemId,
            p_price: price,
            p_starting_balance: startingBalance,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error) {
            const refusal = PURCHASE_REFUSALS.find((code) => error.message?.includes(code));
            if (refusal) return { kind: refusal };
            throw new InternalServerErrorException('Impossible de compléter l’achat');
        }

        return { kind: 'purchased', balance: Number(data) };
    }

    async spendCoins(userId: string, amount: number, startingBalance: number): Promise<SpendResult> {
        const { data, error } = await this.supabaseAdmin.client.rpc('spend_coins', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_user_id: userId,
            p_amount: amount,
            p_starting_balance: startingBalance,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error) {
            if (error.message?.includes(WalletErrorCode.InsufficientFunds)) return { kind: WalletErrorCode.InsufficientFunds };
            throw new InternalServerErrorException('Impossible de débiter le portefeuille');
        }

        return { kind: 'spent', balance: Number(data) };
    }

    // Returns the new balance of every account credited (deleted accounts are skipped).
    async awardCoins(awards: { userId: string; amount: number }[], startingBalance: number): Promise<Map<string, number>> {
        if (awards.length === 0) return new Map();

        const { data, error } = await this.supabaseAdmin.client.rpc('award_coins', {
            /* eslint-disable @typescript-eslint/naming-convention -- Postgres RPC parameter names */
            p_user_ids: awards.map((award) => award.userId),
            p_amounts: awards.map((award) => award.amount),
            p_starting_balance: startingBalance,
            p_max_balance: MAX_WALLET_BALANCE,
            /* eslint-enable @typescript-eslint/naming-convention */
        });

        if (error) {
            throw new InternalServerErrorException('Impossible de verser les récompenses de la partie');
        }

        return new Map(((data ?? []) as WalletRow[]).map((row) => [row.user_id, Number(row.balance)]));
    }
}
