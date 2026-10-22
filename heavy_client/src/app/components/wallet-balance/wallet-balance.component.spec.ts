import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { provideTranslateService } from '@ngx-translate/core';
import { WalletBalanceComponent } from './wallet-balance.component';

const BALANCE = 120;
const NEW_BALANCE = 170;

describe('WalletBalanceComponent', () => {
    let fixture: ComponentFixture<WalletBalanceComponent>;
    const balance = signal<number | null>(BALANCE);

    beforeEach(async () => {
        balance.set(BALANCE);
        await TestBed.configureTestingModule({
            imports: [WalletBalanceComponent],
            providers: [{ provide: WalletStoreService, useValue: { balance } }, provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(WalletBalanceComponent);
        fixture.detectChanges();
    });

    const shownAmount = (): string => fixture.nativeElement.querySelector('.amount').textContent.trim();

    it('shows the balance', () => {
        expect(shownAmount()).toBe(String(BALANCE));
    });

    it('follows every change of the balance', () => {
        balance.set(NEW_BALANCE);
        fixture.detectChanges();
        expect(shownAmount()).toBe(String(NEW_BALANCE));
    });

    it('shows a placeholder until the wallet is loaded', () => {
        balance.set(null);
        fixture.detectChanges();
        expect(shownAmount()).toBe('…');
    });
});
