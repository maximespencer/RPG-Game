import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environments/environment';
import { WalletApiService } from './wallet-api.service';

describe('WalletApiService', () => {
    let service: WalletApiService;
    let http: HttpTestingController;
    const apiUrl = `${environment.serverUrl}/api/wallet`;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [WalletApiService, provideHttpClient(), provideHttpClientTesting()] });
        service = TestBed.inject(WalletApiService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('loads the caller wallet', () => {
        service.getWallet().subscribe();
        const request = http.expectOne(apiUrl);
        expect(request.request.method).toBe('GET');
        request.flush({ balance: 100, ownedItemIds: [] });
    });

    it('buys an item by its id', () => {
        service.purchase('name-color-gold').subscribe();
        const request = http.expectOne(`${apiUrl}/purchases`);
        expect(request.request.method).toBe('POST');
        expect(request.request.body).toEqual({ itemId: 'name-color-gold' });
        request.flush({ balance: 50, ownedItemIds: ['name-color-gold'] });
    });
});
