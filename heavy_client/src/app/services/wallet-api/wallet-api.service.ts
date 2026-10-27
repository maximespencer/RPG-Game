import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { WalletSnapshot } from '@common/interfaces/wallet/wallet.interface';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({ providedIn: 'root' })
export class WalletApiService {
    private readonly apiUrl = `${environment.serverUrl}/api/wallet`;

    constructor(private readonly http: HttpClient) {}

    getWallet(): Observable<WalletSnapshot> {
        return this.http.get<WalletSnapshot>(this.apiUrl);
    }

    purchase(itemId: string): Observable<WalletSnapshot> {
        return this.http.post<WalletSnapshot>(`${this.apiUrl}/purchases`, { itemId });
    }
}
