import { ComponentFixture, TestBed } from '@angular/core/testing';
import { isPasswordValid } from '@app/utils/password-requirements.util';
import { PasswordChecklistComponent } from './password-checklist.component';

describe('PasswordChecklistComponent', () => {
    let component: PasswordChecklistComponent;
    let fixture: ComponentFixture<PasswordChecklistComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PasswordChecklistComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PasswordChecklistComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should mark every requirement as unmet for an empty password', () => {
        component.password = '';
        expect(component.checklist.every((requirement) => !requirement.isMet)).toBeTrue();
    });

    it('should mark every requirement as met for a strong password', () => {
        component.password = 'Password123!';
        expect(component.checklist.every((requirement) => requirement.isMet)).toBeTrue();
    });

    it('should flag missing uppercase, digit and special character individually', () => {
        component.password = 'lowercaseonly';
        const byLabel = (needle: string) => component.checklist.find((requirement) => requirement.label.includes(needle));

        expect(byLabel('Uppercase')?.isMet).toBeFalse();
        expect(byLabel('Digit')?.isMet).toBeFalse();
        expect(byLabel('Special')?.isMet).toBeFalse();
        expect(byLabel('Lowercase')?.isMet).toBeTrue();
    });

    it('should not count a space as the special character, and refuse it outright', () => {
        component.password = 'Password 123';
        const byLabel = (needle: string) => component.checklist.find((requirement) => requirement.label.includes(needle));

        expect(byLabel('Special')?.isMet).toBeFalse();
        expect(isPasswordValid('Password 123!')).toBeFalse();
    });
});
