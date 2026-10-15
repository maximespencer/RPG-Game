import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { environment } from 'src/environments/environment';
import { UserStatisticsService } from './user-statistics.service';

describe('UserStatisticsService', () => {
    let service: UserStatisticsService;
    let http: HttpTestingController;
    const supabase = jasmine.createSpyObj<SupabaseService>('SupabaseService', ['getSession']);

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [UserStatisticsService, provideHttpClient(), provideHttpClientTesting(), { provide: SupabaseService, useValue: supabase }],
        });
        service = TestBed.inject(UserStatisticsService);
        http = TestBed.inject(HttpTestingController);
        // eslint-disable-next-line @typescript-eslint/naming-convention -- field name comes from Supabase's Session type
        supabase.getSession.and.resolveTo({ access_token: 'token-123' } as never);
    });

    afterEach(() => http.verify());

    it('reads account statistics with the current Supabase access token', fakeAsync(() => {
        const expected = [
            { mode: 'classic' as const, gamesPlayed: 2, gamesWon: 1, averageGameLengthSeconds: 90 },
            { mode: 'ctf' as const, gamesPlayed: 0, gamesWon: 0, averageGameLengthSeconds: 0 },
        ];

        service.getStatistics().subscribe((statistics) => expect(statistics).toEqual(expected));
        flushMicrotasks();

        const request = http.expectOne(`${environment.serverUrl}/api/user-statistics`);
        expect(request.request.method).toBe('GET');
        expect(request.request.headers.get('Authorization')).toBe('Bearer token-123');
        request.flush(expected);
    }));
});
