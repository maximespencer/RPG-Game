import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';
import { MainPageComponent } from './main-page.component';

describe('MainPageComponent', () => {
    let component: MainPageComponent;
    let fixture: ComponentFixture<MainPageComponent>;
    let routerSpy: jasmine.SpyObj<Router>;

    beforeEach(async () => {
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        await TestBed.configureTestingModule({
            imports: [MainPageComponent],
            providers: [
                { provide: Router, useValue: routerSpy },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
                provideTranslateService(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MainPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should navigate to /creation', () => {
        component.goToCreation();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/creation']);
    });

    it('should navigate to /admin', () => {
        component.goToAdmin();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin']);
    });

    it('should navigate to /join', () => {
        component.goToJoinGame();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/join']);
    });
});
