import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { environment } from 'src/environments/environment';
import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let supabase: jasmine.SpyObj<SupabaseService>;

  beforeEach(() => {
    supabase = jasmine.createSpyObj('SupabaseService', ['getSession']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: SupabaseService, useValue: supabase },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('adds the Bearer token to application API calls', async () => {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Supabase session field
    supabase.getSession.and.resolveTo({ access_token: 'tok' } as never);
    http.get(`${environment.serverUrl}/api/maps/manageable`).subscribe();
    await Promise.resolve();

    const req = controller.expectOne(`${environment.serverUrl}/api/maps/manageable`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush([]);
  });

  it('adds the same token to friendship API calls', async () => {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Supabase session field
    supabase.getSession.and.resolveTo({ access_token: 'tok' } as never);
    http.get(`${environment.serverUrl}/api/friends`).subscribe();
    await Promise.resolve();

    const req = controller.expectOne(`${environment.serverUrl}/api/friends`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush({ friends: [], incomingRequests: [], outgoingRequests: [] });
  });

  it('leaves other requests untouched', () => {
    http.get('https://example.supabase.co/rest/v1/profiles').subscribe();

    const req = controller.expectOne('https://example.supabase.co/rest/v1/profiles');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    expect(supabase.getSession).not.toHaveBeenCalled();
    req.flush([]);
  });

  it('does not attach a token to a lookalike URL outside the exact API prefix', () => {
    http.get(`${environment.serverUrl}/api.evil/friends`).subscribe();

    const req = controller.expectOne(`${environment.serverUrl}/api.evil/friends`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    expect(supabase.getSession).not.toHaveBeenCalled();
    req.flush([]);
  });

  it('sends the request without a header when signed out (server answers 401)', async () => {
    supabase.getSession.and.resolveTo(null);
    http.get(`${environment.serverUrl}/api/maps/playable`).subscribe({ error: () => undefined });
    await Promise.resolve();

    const req = controller.expectOne(`${environment.serverUrl}/api/maps/playable`);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush(null, { status: 401, statusText: 'Unauthorized' });
  });
});
