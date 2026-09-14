import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { sessionGuard } from './session.guard';

describe('sessionGuard', () => {
  let routerSpy: jasmine.SpyObj<Router>;
  let authStateSpy: jasmine.SpyObj<AuthStateService>;
  let mockRoute: ActivatedRouteSnapshot;
  let mockState: RouterStateSnapshot;

  beforeEach(() => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    authStateSpy = jasmine.createSpyObj('AuthStateService', ['initialize', 'isAuthenticated']);

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: AuthStateService, useValue: authStateSpy },
      ],
    });

    mockRoute = {} as ActivatedRouteSnapshot;
    mockState = { url: '/home' } as RouterStateSnapshot;
  });

  it('should allow navigation when authenticated', async () => {
    authStateSpy.initialize.and.resolveTo();
    authStateSpy.isAuthenticated.and.returnValue(true);

    const result = await TestBed.runInInjectionContext(() => sessionGuard(mockRoute, mockState));

    expect(result).toBeTrue();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('should block navigation and redirect to /welcome when not authenticated', async () => {
    authStateSpy.initialize.and.resolveTo();
    authStateSpy.isAuthenticated.and.returnValue(false);

    const result = await TestBed.runInInjectionContext(() => sessionGuard(mockRoute, mockState));

    expect(result).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/welcome']);
  });
});
