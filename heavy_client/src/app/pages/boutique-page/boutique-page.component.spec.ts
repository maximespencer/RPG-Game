import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { PurchaseOutcome, WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { WalletErrorCode } from '@common/enums/wallet-error-code.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { BoutiquePageComponent } from './boutique-page.component';

const ITEMS_PER_TYPE = 4;
const RICH_BALANCE = 1000;

describe('BoutiquePageComponent', () => {
    let fixture: ComponentFixture<BoutiquePageComponent>;
    let component: BoutiquePageComponent;
    let ownedIds: WritableSignal<ReadonlySet<string>>;
    let balance: WritableSignal<number | null>;
    let purchaseOutcome: PurchaseOutcome;

    beforeEach(async () => {
        ownedIds = signal<ReadonlySet<string>>(new Set());
        balance = signal<number | null>(RICH_BALANCE);
        purchaseOutcome = 'purchased';
        const wallet = {
            balance,
            isOwned: (id: string) => ownedIds().has(id),
            purchase: jasmine.createSpy('purchase').and.callFake(async (id: string) => {
                if (purchaseOutcome === 'purchased') ownedIds.set(new Set([...ownedIds(), id]));
                return purchaseOutcome;
            }),
        };

        await TestBed.configureTestingModule({
            imports: [BoutiquePageComponent],
            providers: [
                BoutiqueStoreService,
                { provide: WalletStoreService, useValue: wallet },
                {
                    provide: SupabaseService,
                    useValue: { getAvatarPublicUrl: (path: string) => `https://avatars.test/${path}`, signOut: jasmine.createSpy() },
                },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(BoutiquePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('defaults to the game-avatar section with its 4 items', () => {
        expect(component.activeSection).toBe('gameAvatar');
        expect(fixture.nativeElement.querySelectorAll('.item-card').length).toBe(ITEMS_PER_TYPE);
    });

    it('switches sections on tab click', () => {
        const [, profileAvatarTab] = fixture.nativeElement.querySelectorAll('.section-tabs button');
        profileAvatarTab.click();
        fixture.detectChanges();
        expect(component.activeSection).toBe('profileAvatar');
    });

    it('clicking the price tag opens a purchase confirmation instead of buying immediately', () => {
        const item = component.store.itemsByType('gameAvatar')[0];
        const priceTag = fixture.nativeElement.querySelector('.item-card .price-tag');
        priceTag.click();
        fixture.detectChanges();

        expect(component.pendingPurchase).toEqual(item);
        expect(component.store.isOwned(item.id)).toBeFalse();
    });

    it('shows the balance', () => {
        expect(fixture.nativeElement.querySelector('.balance-row app-wallet-balance').textContent).toContain(String(RICH_BALANCE));
    });

    it('confirming the purchase buys the item and swaps the price tag for a bought badge', async () => {
        const item = component.store.itemsByType('gameAvatar')[0];
        component.requestPurchase(item);
        await component.handlePurchaseAction('confirm');
        fixture.detectChanges();

        expect(component.store.isOwned(item.id)).toBeTrue();
        const card = fixture.nativeElement.querySelector('.item-card');
        expect(card.querySelector('.status-badge.bought')).not.toBeNull();
        expect(card.querySelector('.price-tag')).toBeNull();
    });

    it('refuses on the spot an item the balance cannot cover, without asking the server', () => {
        balance.set(0);
        const item = component.store.itemsByType('gameAvatar')[0];

        component.requestPurchase(item);

        expect(component.pendingPurchase).toBeNull();
        expect(component.purchaseErrorKey).toBe('boutique.errors.insufficientFunds');
        expect(component.store.wallet.purchase).not.toHaveBeenCalled();
    });

    it('shows why the server refused a purchase and leaves the item unowned', async () => {
        purchaseOutcome = WalletErrorCode.InsufficientFunds;
        const item = component.store.itemsByType('gameAvatar')[0];
        component.requestPurchase(item);

        await component.handlePurchaseAction('confirm');

        expect(component.purchaseErrorKey).toBe('boutique.errors.insufficientFunds');
        expect(component.store.isOwned(item.id)).toBeFalse();
    });

    it('offers to equip a bought color', () => {
        ownedIds.set(new Set(['name-color-gold']));
        component.selectSection('nameColor');
        fixture.detectChanges();

        const card = fixture.nativeElement.querySelector('.item-card');
        expect(card.querySelector('.equip-button')).not.toBeNull();
        expect(card.querySelector('.price-tag')).toBeNull();
    });

    it('keeps a bought game avatar as bought, since it is picked per game', () => {
        ownedIds.set(new Set(['game-avatar-nebula']));
        fixture.detectChanges();

        const card = fixture.nativeElement.querySelector('.item-card');
        expect(card.querySelector('.status-badge.bought')).not.toBeNull();
        expect(card.querySelector('.equip-button')).toBeNull();
    });

    it('cancelling the purchase leaves the item unowned', async () => {
        const item = component.store.itemsByType('gameAvatar')[0];
        component.requestPurchase(item);
        await component.handlePurchaseAction('cancel');
        fixture.detectChanges();

        expect(component.store.isOwned(item.id)).toBeFalse();
        expect(component.pendingPurchase).toBeNull();
    });
});
