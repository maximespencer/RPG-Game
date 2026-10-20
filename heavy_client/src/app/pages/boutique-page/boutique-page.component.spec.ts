import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { BoutiqueStoreService } from '@app/services/boutique-store/boutique-store.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { BoutiquePageComponent } from './boutique-page.component';

const ITEMS_PER_TYPE = 4;

describe('BoutiquePageComponent', () => {
    let fixture: ComponentFixture<BoutiquePageComponent>;
    let component: BoutiquePageComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BoutiquePageComponent],
            providers: [
                BoutiqueStoreService,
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

    it('confirming the purchase buys the item and swaps the price tag for a bought badge', () => {
        const item = component.store.itemsByType('gameAvatar')[0];
        component.requestPurchase(item);
        component.handlePurchaseAction('confirm');
        fixture.detectChanges();

        expect(component.store.isOwned(item.id)).toBeTrue();
        const card = fixture.nativeElement.querySelector('.item-card');
        expect(card.querySelector('.status-badge.bought')).not.toBeNull();
        expect(card.querySelector('.price-tag')).toBeNull();
    });

    it('cancelling the purchase leaves the item unowned', () => {
        const item = component.store.itemsByType('gameAvatar')[0];
        component.requestPurchase(item);
        component.handlePurchaseAction('cancel');
        fixture.detectChanges();

        expect(component.store.isOwned(item.id)).toBeFalse();
        expect(component.pendingPurchase).toBeNull();
    });
});
