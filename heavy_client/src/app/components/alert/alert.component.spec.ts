import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { provideTranslateService } from '@ngx-translate/core';
import { AlertComponent } from './alert.component';

const AUTO_CLOSE_TIME = 2000;

describe('AlertComponent Template Tests', () => {
    let component: AlertComponent;
    let fixture: ComponentFixture<AlertComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AlertComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(AlertComponent);
        component = fixture.componentInstance;
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should render the message when provided', () => {
        component.message = AlertMessage.MapDeletedSuccess;
        fixture.detectChanges();

        const span = fixture.debugElement.query(By.css('span')).nativeElement;
        expect(span.textContent).toBe(AlertMessage.MapDeletedSuccess);
    });

    it('should not render the alert div if message is null', () => {
        component.message = null;
        fixture.detectChanges();

        const div = fixture.debugElement.query(By.css('.alert'));
        expect(div).toBeNull();
    });

    it('should apply the correct type class', () => {
        component.type = AlertType.Success;
        component.message = AlertMessage.MapDeletedSuccess;
        fixture.detectChanges();

        const div = fixture.debugElement.query(By.css('.alert')).nativeElement;
        expect(div.classList).toContain('success');
    });

    it('should render a close button', () => {
        component.message = AlertMessage.MapDeletedSuccess;
        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('.close-btn')).nativeElement;
        expect(button).toBeTruthy();
        expect(button.textContent).toContain('×');
    });

    it('should call onClose when close button is clicked', () => {
        component.message = AlertMessage.MapDeletedSuccess;
        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('.close-btn'));
        button.triggerEventHandler('click', null);
        fixture.detectChanges();

        expect(component.message).toBeNull();
    });

    it('should auto-close after the specified duration', fakeAsync(() => {
        component.message = AlertMessage.MapDeletedSuccess;
        component.autoClose = true;
        component.duration = 2000;
        fixture.detectChanges();

        tick(AUTO_CLOSE_TIME);
        fixture.detectChanges();

        const div = fixture.debugElement.query(By.css('.alert'));
        expect(component.message).toBeNull();
        expect(div).toBeNull();
    }));
});
