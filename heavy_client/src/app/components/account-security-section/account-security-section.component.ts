import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PasswordChecklistComponent } from '@app/components/password-checklist/password-checklist.component';
import { NoWhitespaceDirective } from '@app/directives/no-whitespace/no-whitespace.directive';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-account-security-section',
    imports: [FormsModule, PasswordChecklistComponent, NoWhitespaceDirective, TranslatePipe],
    templateUrl: './account-security-section.component.html',
    styleUrl: './account-security-section.component.scss',
})
export class AccountSecuritySectionComponent {
    @Input() newPassword = '';
    @Input() confirmPassword = '';
    @Input() confirmPasswordError: string | null = null;
    @Input() showPassword = false;
    @Input() showConfirmPassword = false;
    @Input() isNewPasswordFieldValid = false;
    @Input() isNewPasswordFieldInvalid = false;
    @Input() isPasswordSaveDisabled = true;

    @Output() newPasswordChanged = new EventEmitter<string>();
    @Output() confirmPasswordChanged = new EventEmitter<string>();
    @Output() passwordVisibilityToggled = new EventEmitter<void>();
    @Output() confirmPasswordVisibilityToggled = new EventEmitter<void>();
    @Output() passwordSaveRequested = new EventEmitter<void>();

    protected onNewPasswordChange(value: string): void {
        this.newPassword = value;
        this.newPasswordChanged.emit(value);
    }

    protected onConfirmPasswordChange(value: string): void {
        this.confirmPassword = value;
        this.confirmPasswordChanged.emit(value);
    }
}
