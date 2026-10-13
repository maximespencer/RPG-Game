import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { DeleteAccountDialogComponent } from './delete-account-dialog.component';

describe('DeleteAccountDialogComponent', () => {
    let component: DeleteAccountDialogComponent;
    let fixture: ComponentFixture<DeleteAccountDialogComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DeleteAccountDialogComponent],
            providers: [provideTranslateService({ lang: 'fr' })],
        }).compileComponents();

        TestBed.inject(TranslateService).setTranslation('fr', { account: { deleteConfirmKeyword: 'SUPPRIMER' } });

        fixture = TestBed.createComponent(DeleteAccountDialogComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should keep the confirm button disabled until the keyword is typed', () => {
        expect(component.isConfirmDisabled).toBeTrue();

        component['typedValue'] = 'not quite';
        expect(component.isConfirmDisabled).toBeTrue();

        component['typedValue'] = 'supprimer';
        expect(component.isConfirmDisabled).toBeFalse();
    });

    it('should not emit confirmed while the confirm button is disabled', () => {
        spyOn(component.confirmed, 'emit');
        component.onConfirm();
        expect(component.confirmed.emit).not.toHaveBeenCalled();
    });

    it('should emit confirmed once the keyword matches', () => {
        spyOn(component.confirmed, 'emit');
        component['typedValue'] = 'SUPPRIMER';
        component.onConfirm();
        expect(component.confirmed.emit).toHaveBeenCalled();
    });

    it('should emit cancelled when cancel is triggered', () => {
        spyOn(component.cancelled, 'emit');
        component.onCancel();
        expect(component.cancelled.emit).toHaveBeenCalled();
    });
});
