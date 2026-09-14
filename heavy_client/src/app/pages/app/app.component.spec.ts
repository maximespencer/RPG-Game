import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from '@app/pages/app/app.component';

describe('AppComponent', () => {
    let fixtureMock: ComponentFixture<AppComponent>;
    let component: AppComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AppComponent],
            providers: [provideHttpClient(), provideRouter([])],
        }).compileComponents();

        fixtureMock = TestBed.createComponent(AppComponent);
        component = fixtureMock.componentInstance;
    });

    it('should create the app', () => {
        const fixture = TestBed.createComponent(AppComponent);
        const app = fixture.componentInstance;
        expect(app).toBeTruthy();
    });

    it('should disable context menu from right click', () => {
        const mockEvent = new MouseEvent('contextmenu');
        const preventDefaultSpy = spyOn(mockEvent, 'preventDefault');

        component.disableRightClick(mockEvent);

        document.dispatchEvent(mockEvent);
        expect(preventDefaultSpy).toHaveBeenCalled();
    });
});
