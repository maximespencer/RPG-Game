import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { UserGameModeStatistics } from '@app/interfaces/user-game-statistics.interface';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { Observable, from, switchMap, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({ providedIn: 'root' })
export class UserStatisticsService {
    constructor(
        private readonly http: HttpClient,
        private readonly supabaseService: SupabaseService,
    ) {}

    getStatistics(): Observable<UserGameModeStatistics[]> {
        return from(this.supabaseService.getSession()).pipe(
            switchMap((session) => {
                if (!session) return throwError(() => new Error('Missing authenticated session'));

                return this.http.get<UserGameModeStatistics[]>(`${environment.serverUrl}/api/user-statistics`, {
                    headers: new HttpHeaders().set('Authorization', `Bearer ${session.access_token}`),
                });
            }),
        );
    }
}
