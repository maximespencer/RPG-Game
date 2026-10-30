import { TestBed } from '@angular/core/testing';
import { BOUTIQUE_CATALOG } from '@app/models/boutique/boutique-catalog';
import { BoutiqueItem } from '@app/models/boutique/boutique-item.model';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { LanguageEnum } from '@common/enums/language.enum';
import { ProfileAvatarEnum } from '@common/enums/profile-avatar.enum';
import { ThemeEnum } from '@common/enums/theme.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject } from 'rxjs';
import { EquipmentService } from './equipment.service';

const item = (id: string): BoutiqueItem => BOUTIQUE_CATALOG.find((candidate) => candidate.id === id) as BoutiqueItem;

describe('EquipmentService', () => {
    let service: EquipmentService;
    let currentUser$: BehaviorSubject<UserProfile | null>;
    let supabase: jasmine.SpyObj<SupabaseService>;
    let authState: jasmine.SpyObj<AuthStateService>;
    const owned = new Set(['name-color-gold', 'profile-avatar-golden', 'game-avatar-nebula']);
    const user: UserProfile = {
        id: 'user-1',
        username: 'Player',
        avatar: ProfileAvatarEnum.Profile1,
        isOnline: true,
        theme: ThemeEnum.Dark,
        language: LanguageEnum.French,
        customAvatarPath: 'user-1/photo.png',
        nameColor: null,
    };

    beforeEach(() => {
        currentUser$ = new BehaviorSubject<UserProfile | null>(user);
        supabase = jasmine.createSpyObj('SupabaseService', ['updateNameColor', 'updateAvatar']);
        supabase.updateNameColor.and.resolveTo();
        supabase.updateAvatar.and.resolveTo({ avatar: ProfileAvatarEnum.Profile13, customAvatarPath: null });
        authState = jasmine.createSpyObj('AuthStateService', ['setCurrentUser'], { currentUser$ });
        authState.setCurrentUser.and.callFake((profile) => currentUser$.next(profile));

        TestBed.configureTestingModule({
            providers: [
                EquipmentService,
                { provide: AuthStateService, useValue: authState },
                { provide: SupabaseService, useValue: supabase },
                { provide: WalletStoreService, useValue: { isOwned: (id: string) => owned.has(id) } },
            ],
        });
        service = TestBed.inject(EquipmentService);
    });

    it('only equips the profile avatars and colors the account owns', () => {
        expect(service.canEquip(item('name-color-gold'))).toBeTrue();
        expect(service.canEquip(item('profile-avatar-golden'))).toBeTrue();
        expect(service.canEquip(item('name-color-pink'))).toBeFalse();
        expect(service.canEquip(item('game-avatar-nebula'))).toBeFalse();
    });

    it('wears a color and tells the rest of the app', async () => {
        await expectAsync(service.equip(item('name-color-gold'))).toBeResolvedTo(true);

        expect(supabase.updateNameColor).toHaveBeenCalledWith('user-1', 'name-color-gold');
        expect(currentUser$.value?.nameColor).toBe('name-color-gold');
        expect(service.isEquipped(item('name-color-gold'))).toBeTrue();
    });

    it('goes back to the default color', async () => {
        currentUser$.next({ ...user, nameColor: 'name-color-gold' });

        await expectAsync(service.setNameColor(null)).toBeResolvedTo(true);

        expect(supabase.updateNameColor).toHaveBeenCalledWith('user-1', null);
        expect(currentUser$.value?.nameColor).toBeNull();
    });

    it('refuses a color that is not owned without asking the database', async () => {
        await expectAsync(service.setNameColor('name-color-pink')).toBeResolvedTo(false);
        expect(supabase.updateNameColor).not.toHaveBeenCalled();
    });

    it('wears a profile avatar in place of the custom photo', async () => {
        await expectAsync(service.equip(item('profile-avatar-golden'))).toBeResolvedTo(true);

        expect(supabase.updateAvatar).toHaveBeenCalledWith('user-1', { kind: 'predefined', avatar: ProfileAvatarEnum.Profile13 }, 'user-1/photo.png');
        expect(service.isEquipped(item('profile-avatar-golden'))).toBeTrue();
    });

    it('reports a save that failed', async () => {
        supabase.updateNameColor.and.rejectWith(new Error('refused'));

        await expectAsync(service.equip(item('name-color-gold'))).toBeResolvedTo(false);
        expect(currentUser$.value?.nameColor).toBeNull();
    });
});
