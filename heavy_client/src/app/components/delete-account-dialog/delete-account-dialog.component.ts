import { Component, EventEmitter, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DELETE_CONFIRMATION_KEYWORD } from '@app/consts/auth-consts';
import { ModalDirective } from '@app/directives/modal/modal.directive';

@Component({
  selector: 'app-delete-account-dialog',
  imports: [FormsModule, ModalDirective],
  templateUrl: './delete-account-dialog.component.html',
  styleUrl: './delete-account-dialog.component.scss',
})
export class DeleteAccountDialogComponent {
  @Output() confirmed = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly confirmationKeyword = DELETE_CONFIRMATION_KEYWORD;
  protected typedValue = '';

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
