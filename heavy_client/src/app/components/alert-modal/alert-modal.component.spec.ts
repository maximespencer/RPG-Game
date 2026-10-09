import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { AlertModalComponent } from './alert-modal.component';
import { By } from '@angular/platform-browser';
import { provideTranslateService } from '@ngx-translate/core';

describe('AlertModalComponent', () => {
    let component: AlertModalComponent;
    let fixture: ComponentFixture<AlertModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AlertModalComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(AlertModalComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should emit action when a button is clicked', () => {
        spyOn(component.action, 'emit');

        component.buttons = [{ label: 'Retry', action: 'retry' }];
        component.message = 'Test message';

        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('button'));
        expect(button).not.toBeNull();

        button.triggerEventHandler('click');

        expect(component.action.emit).toHaveBeenCalledWith('retry');
    });

    it('should still show its (default) button when autoClose is true, to dismiss early', () => {
        component.autoClose = true;
        component.message = 'Test message';

        fixture.detectChanges();

        const button = fixture.debugElement.query(By.css('button'));
        expect(button).not.toBeNull();
        expect(button.nativeElement.textContent.trim()).toBe('OK');
    });

    it('should not show any button when autoClose is true and buttons is explicitly empty', () => {
        component.autoClose = true;
        component.buttons = [];
        component.message = 'Test message';

        fixture.detectChanges();

        expect(fixture.debugElement.query(By.css('button'))).toBeNull();
    });

    it('should cancel the pending auto-close when dismissed early by its button', fakeAsync(() => {
        spyOn(component.action, 'emit');
        const DELAY = 1000;
        component.autoClose = true;
        component.autoCloseDelay = DELAY;
        component.message = 'Test message';
        component.ngOnChanges({
            message: {
                currentValue: 'Test message',
                previousValue: null,
                firstChange: true,
                isFirstChange: () => true,
            },
        });

        component.handleButtonClick('close');
        expect(component.action.emit).toHaveBeenCalledTimes(1);

        tick(DELAY);
        expect(component.action.emit).toHaveBeenCalledTimes(1);
    }));

    it('should dismiss on Enter when there is exactly one button', () => {
        spyOn(component.action, 'emit');
        component.message = 'Test message';
        component.buttons = [{ label: 'OK', action: 'close' }];

        component.onEnter();

        expect(component.action.emit).toHaveBeenCalledWith('close');
    });

    it('should ignore Enter when there are two buttons, since neither is a safe default', () => {
        spyOn(component.action, 'emit');
        component.message = 'Test message';
        component.buttons = [
            { label: 'Réessayer', action: 'retry' },
            { label: 'Quitter', action: 'quit' },
        ];

        component.onEnter();

        expect(component.action.emit).not.toHaveBeenCalled();
    });

    it('should ignore Enter when there is no message shown', () => {
        spyOn(component.action, 'emit');
        component.message = null;

        component.onEnter();

        expect(component.action.emit).not.toHaveBeenCalled();
    });

    it('should auto-close after delay when autoClose is true', fakeAsync(() => {
        spyOn(component.action, 'emit');

        component.autoClose = true;
        component.autoCloseDelay = 500;
        component.message = 'Test message';

        component.ngOnChanges({
            message: {
                currentValue: 'Test message',
                previousValue: null,
                firstChange: true,
                isFirstChange: () => true,
            },
        });

        const TICK = 499;
        tick(TICK);
        expect(component.action.emit).not.toHaveBeenCalled();

        tick(1);
        expect(component.action.emit).toHaveBeenCalledWith('close');
    }));

    it('should NOT auto-close when autoClose is false', fakeAsync(() => {
        spyOn(component.action, 'emit');

        component.autoClose = false;
        component.message = 'Hello';

        component.ngOnChanges({
            message: {
                currentValue: 'Hello',
                previousValue: null,
                firstChange: true,
                isFirstChange: () => true,
            },
        });

        const DELAY = 3000;
        tick(DELAY);

        expect(component.action.emit).not.toHaveBeenCalled();
    }));

    it('should reset autoClose timer when message changes', fakeAsync(() => {
        spyOn(window, 'clearTimeout').and.callThrough();
        spyOn(component.action, 'emit');

        component.autoClose = true;
        component.autoCloseDelay = 1000;

        component.message = 'First';
        component.ngOnChanges({
            message: {
                currentValue: 'First',
                previousValue: null,
                firstChange: true,
                isFirstChange: () => true,
            },
        });

        const TICK2 = 500;
        tick(TICK2);

        component.message = 'Second';
        component.ngOnChanges({
            message: {
                currentValue: 'Second',
                previousValue: 'First',
                firstChange: false,
                isFirstChange: () => false,
            },
        });

        expect(clearTimeout).toHaveBeenCalled();
        const TICK3 = 999;
        tick(TICK3);
        expect(component.action.emit).not.toHaveBeenCalled();

        tick(1);
        expect(component.action.emit).toHaveBeenCalledWith('close');
    }));

    describe('keyboard', () => {
        // Regression: focus stayed on the form behind the alert, so Enter re-submitted it instead of dismissing.
        it('should move focus to the alert button when it appears', () => {
            component.message = 'Test message';
            fixture.detectChanges();
            expect(document.activeElement?.textContent?.trim()).toBe('OK');
        });

        it('should emit close on Escape when the alert offers a close button', () => {
            spyOn(component.action, 'emit');
            component.message = 'Test message';
            fixture.detectChanges();
            const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
            dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            expect(component.action.emit).toHaveBeenCalledWith('close');
        });

        it('should not dismiss a choice-only alert on Escape', () => {
            spyOn(component.action, 'emit');
            component.buttons = [
                { label: 'A', action: 'a' },
                { label: 'B', action: 'b' },
            ];
            component.message = 'Pick one';
            fixture.detectChanges();
            const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
            dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            expect(component.action.emit).not.toHaveBeenCalled();
        });
    });
});
