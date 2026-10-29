import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ModalDirective } from '@app/directives/modal/modal.directive';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-destructive-dialog',
    imports: [MatIconModule, ModalDirective, TranslatePipe],
    templateUrl: './destructive-dialog.component.html',
    styleUrl: './destructive-dialog.component.scss',
})
export class DestructiveDialogComponent {
    @Input() message: string;
    @Input() messageParams: Record<string, unknown> | undefined;
    @Input() confirmDisabled: boolean = false;
    @Input() showCancelButton: boolean = true;
    @Input() cancelLabel = 'common.cancel';
    @Input() confirmLabel = 'common.confirm';
    @Input() backLabel: string | null = null;
    @Input() dismissible = true;
    @Output() okClicked = new EventEmitter<void>();
    @Output() cancelClicked = new EventEmitter<void>();
    @Output() backClicked = new EventEmitter<void>();

    onOk() {
        this.okClicked.emit();
    }

    onCancel() {
        this.cancelClicked.emit();
    }
}
