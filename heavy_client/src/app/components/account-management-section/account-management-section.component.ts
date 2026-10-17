import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-account-management-section',
    imports: [TranslatePipe],
    templateUrl: './account-management-section.component.html',
    styleUrl: './account-management-section.component.scss',
})
export class AccountManagementSectionComponent {
    @Input() isDeleting = false;
    @Output() logoutRequested = new EventEmitter<void>();
    @Output() deleteRequested = new EventEmitter<void>();
}
