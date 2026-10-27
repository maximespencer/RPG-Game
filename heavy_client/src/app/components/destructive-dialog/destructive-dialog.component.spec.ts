import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTranslateService } from '@ngx-translate/core';
import { DestructiveDialogComponent } from './destructive-dialog.component';

describe('DestructiveDialogComponent', () => {
    let component: DestructiveDialogComponent;
    let fixture: ComponentFixture<DestructiveDialogComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DestructiveDialogComponent],
            providers: [provideTranslateService()],
        }).compileComponents();

        fixture = TestBed.createComponent(DestructiveDialogComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        fixture.detectChanges();
        expect(component).toBeTruthy();
    });

    it('should display the provided message', () => {
        const TEST_MESSAGE = 'Voulez-vous vraiment supprimer ?';
        component.message = TEST_MESSAGE;
        fixture.detectChanges();

        const messageEl = fixture.debugElement.query(By.css('p')).nativeElement;
        expect(messageEl.textContent).toContain(TEST_MESSAGE);
    });

    it('should emit okClicked when confirm button is clicked', () => {
        spyOn(component.okClicked, 'emit');
        fixture.detectChanges();

        const confirmButton = fixture.debugElement.queryAll(By.css('button'))[1];
        confirmButton.nativeElement.click();

        expect(component.okClicked.emit).toHaveBeenCalled();
    });

    it('should emit cancelClicked when cancel button is clicked', () => {
        spyOn(component.cancelClicked, 'emit');
        fixture.detectChanges();

        const cancelButton = fixture.debugElement.queryAll(By.css('button'))[0];
        cancelButton.nativeElement.click();

        expect(component.cancelClicked.emit).toHaveBeenCalled();
    });

    it('should emit cancelClicked when backdrop is clicked', () => {
        spyOn(component.cancelClicked, 'emit');
        fixture.detectChanges();

        const backdrop = fixture.debugElement.query(By.css('.dialog-backdrop'));
        backdrop.triggerEventHandler('click', new MouseEvent('click'));

        expect(component.cancelClicked.emit).toHaveBeenCalled();
    });

    it('should support a required two-choice dialog', () => {
        spyOn(component.cancelClicked, 'emit');
        component.cancelLabel = 'creation.public';
        component.confirmLabel = 'creation.friendsOnly';
        component.dismissible = false;
        fixture.detectChanges();

        const buttons = fixture.debugElement.queryAll(By.css('button'));
        const backdrop = fixture.debugElement.query(By.css('.dialog-backdrop'));
        backdrop.triggerEventHandler('click', new MouseEvent('click'));

        expect(buttons[0].nativeElement.textContent).toContain('creation.public');
        expect(buttons[1].nativeElement.textContent).toContain('creation.friendsOnly');
        expect(component.cancelClicked.emit).not.toHaveBeenCalled();
    });

    it('should not emit cancelClicked when clicking inside the dialog box', () => {
        spyOn(component.cancelClicked, 'emit');
        fixture.detectChanges();

        const dialogBox = fixture.debugElement.query(By.css('.dialog-box'));
        dialogBox.triggerEventHandler('click', new MouseEvent('click'));

        expect(component.cancelClicked.emit).not.toHaveBeenCalled();
    });
});
