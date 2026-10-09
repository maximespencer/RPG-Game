import { CommonModule } from '@angular/common';
import { Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { ModalDirective } from '@app/directives/modal/modal.directive';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-alert-modal',
    imports: [CommonModule, ModalDirective, TranslatePipe],
    templateUrl: './alert-modal.component.html',
    styleUrl: './alert-modal.component.scss',
})
export class AlertModalComponent implements OnChanges {
    @Input() message: string | null = null;
    @Input() type: AlertType = AlertType.Info;
    @Input() buttons: { label: string; action: string | SanctuaryMode }[] = [{ label: 'OK', action: 'close' }];

    @Input() buttonsAlign: 'center' | 'right' = 'center';

    @Input() autoClose = false;
    @Input() autoCloseDelay = 2500;

    @Output() action = new EventEmitter<string>();

    private timeoutId?: ReturnType<typeof setTimeout>;

    ngOnChanges(changes: SimpleChanges): void {
        if (changes.message?.currentValue && this.autoClose) {
            clearTimeout(this.timeoutId);
            this.timeoutId = setTimeout(() => this.action.emit('close'), this.autoCloseDelay);
        }
    }

    handleButtonClick(action: string) {
        clearTimeout(this.timeoutId);
        this.action.emit(action);
    }

    @HostListener('document:keydown.enter')
    onEnter(): void {
        if (this.message && this.buttons.length === 1) {
            this.handleButtonClick(this.buttons[0].action.toString());
        }
    }

    // Escape only dismisses an alert that offers a plain close; one asking for a choice must be answered.
    handleEscape(): void {
        if (this.autoClose || this.buttons.some((button) => button.action === 'close')) this.action.emit('close');
    }
}
