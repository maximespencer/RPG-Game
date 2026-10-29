import { inject, Injectable } from '@angular/core';
import { BoutiqueItem } from '@app/models/boutique/boutique-item.model';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { EXCLUSIVE_PROFILE_AVATARS } from '@common/constants/boutique.const';

/**
 * Wears what the account bought: a profile avatar or a username color. Both live on the profile row,
 * written here like the rest of the profile; the database refuses an item that is not owned.
 */
@Injectable({ providedIn: 'root' })
export class EquipmentService {
    private readonly authState = inject(AuthStateService);
    private readonly supabase = inject(SupabaseService);
    private readonly wallet = inject(WalletStoreService);

    canEquip(item: BoutiqueItem): boolean {
        return (item.type === 'profileAvatar' || item.type === 'nameColor') && this.wallet.isOwned(item.id);
    }

    isEquipped(item: BoutiqueItem): boolean {
        const user = this.authState.currentUser$.value;
        if (!user) return false;
        if (item.type === 'nameColor') return user.nameColor === item.id;
        if (item.type === 'profileAvatar') return !user.customAvatarPath && user.avatar === EXCLUSIVE_PROFILE_AVATARS[item.id];
        return false;
    }

    // Resolves to false when it could not be saved.
    async equip(item: BoutiqueItem): Promise<boolean> {
        if (!this.canEquip(item)) return false;
        if (item.type === 'nameColor') return this.setNameColor(item.id);

        const user = this.authState.currentUser$.value;
        const avatar = EXCLUSIVE_PROFILE_AVATARS[item.id];
        if (!user || !avatar) return false;
        try {
            const changes = await this.supabase.updateAvatar(user.id, { kind: 'predefined', avatar }, user.customAvatarPath);
            this.authState.setCurrentUser({ ...user, ...changes });
            return true;
        } catch {
            return false;
        }
    }

    // Null goes back to the default color.
    async setNameColor(nameColor: string | null): Promise<boolean> {
        const user = this.authState.currentUser$.value;
        if (!user) return false;
        if (nameColor !== null && !this.wallet.isOwned(nameColor)) return false;
        try {
            await this.supabase.updateNameColor(user.id, nameColor);
            this.authState.setCurrentUser({ ...user, nameColor });
            return true;
        } catch {
            return false;
        }
    }
}
