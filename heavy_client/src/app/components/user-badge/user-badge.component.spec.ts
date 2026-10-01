import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { BehaviorSubject } from 'rxjs';
import { UserBadgeComponent } from './user-badge.component';

describe('UserBadgeComponent', () => {
  let component: UserBadgeComponent;
  let fixture: ComponentFixture<UserBadgeComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let supabaseServiceSpy: jasmine.SpyObj<SupabaseService>;
  let currentUser$: BehaviorSubject<UserProfile | null>;

  const mockProfile: UserProfile = { id: 'user-1', username: 'Player', avatar: AvatarEnum.Avatar1, isOnline: true };

  beforeEach(async () => {
    currentUser$ = new BehaviorSubject<UserProfile | null>(mockProfile);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    supabaseServiceSpy = jasmine.createSpyObj('SupabaseService', ['signOut', 'getAvatarPublicUrl']);
    supabaseServiceSpy.signOut.and.resolveTo();
    supabaseServiceSpy.getAvatarPublicUrl.and.callFake((path: string) => `https://storage.example.test/avatars/${path}`);

    await TestBed.configureTestingModule({
      imports: [UserBadgeComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: SupabaseService, useValue: supabaseServiceSpy },
        { provide: AuthStateService, useValue: { currentUser$, setCurrentUser: jasmine.createSpy('setCurrentUser') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UserBadgeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the current user avatar and username', () => {
    const compiled = fixture.debugElement.nativeElement;
    expect(compiled.querySelector('.user-name').textContent).toContain('Player');
  });

  it('should render the custom avatar photo instead of the predefined one when set', () => {
    currentUser$.next({ ...mockProfile, customAvatarPath: 'user-1/avatar.jpg' });
    fixture.detectChanges();

    const img = fixture.debugElement.nativeElement.querySelector('.user-avatar') as HTMLImageElement;
    expect(img.src).toBe('https://storage.example.test/avatars/user-1/avatar.jpg');
    expect(supabaseServiceSpy.getAvatarPublicUrl).toHaveBeenCalledWith('user-1/avatar.jpg');
  });

  it('should navigate to /account when the identity is clicked', () => {
    component.goToAccount();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/account']);
  });

  it('should sign out and navigate to /welcome with a toast when logging out', async () => {
    await component.logout();

    expect(supabaseServiceSpy.signOut).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/welcome'], jasmine.objectContaining({ state: jasmine.any(Object) }));
  });

  it('should render nothing when there is no current user', () => {
    currentUser$.next(null);
    fixture.detectChanges();
    const compiled = fixture.debugElement.nativeElement;
    expect(compiled.querySelector('.user-badge')).toBeNull();
  });
});
