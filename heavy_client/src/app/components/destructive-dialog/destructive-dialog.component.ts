import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ModalDirective } from '@app/directives/modal/modal.directive';

@Component({
  selector: 'app-destructive-dialog',
  imports: [ModalDirective],
  templateUrl: './destructive-dialog.component.html',
  styleUrl: './destructive-dialog.component.scss'
})
export class DestructiveDialogComponent {
  @Input() message: string;
  @Input() confirmDisabled: boolean = false;
  @Input() showCancelButton: boolean = true;
  @Output() okClicked = new EventEmitter<void>();
  @Output() cancelClicked = new EventEmitter<void>();

  onOk() {
    this.okClicked.emit();
  }

  onCancel() {
    this.cancelClicked.emit();
  }
}
