import { Component, EventEmitter, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalDirective } from '@app/directives/modal/modal.directive';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

@Component({
    selector: 'app-delete-account-dialog',
    imports: [FormsModule, ModalDirective, TranslatePipe],
    templateUrl: './delete-account-dialog.component.html',
    styleUrl: './delete-account-dialog.component.scss',
})
export class DeleteAccountDialogComponent {
    private readonly translateService = inject(TranslateService);

    @Output() confirmed = new EventEmitter<void>();
    @Output() cancelled = new EventEmitter<void>();

    protected typedValue = '';

    // A plain getter (not bound once at construction): it must read the current language whenever
    // the dialog renders, so it stays correct if the language changes while it is open.
    protected get confirmationKeyword(): string {
        return this.translateService.instant('account.deleteConfirmKeyword');
    }

    get isConfirmDisabled(): boolean {
        return this.typedValue.trim().toUpperCase() !== this.confirmationKeyword;
    }

    onConfirm(): void {
        if (this.isConfirmDisabled) return;
        this.confirmed.emit();
    }

    onCancel(): void {
        this.cancelled.emit();
    }
}
