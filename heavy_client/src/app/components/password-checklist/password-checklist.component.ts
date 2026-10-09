import { Component, Input } from '@angular/core';
import { PASSWORD_REQUIREMENTS } from '@app/utils/password-requirements.util';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-password-checklist',
    imports: [TranslatePipe],
    templateUrl: './password-checklist.component.html',
    styleUrl: './password-checklist.component.scss',
})
export class PasswordChecklistComponent {
    @Input() password = '';

    get checklist(): { label: string; isMet: boolean }[] {
        return PASSWORD_REQUIREMENTS.map((requirement) => ({ label: requirement.label, isMet: requirement.test(this.password) }));
    }
}
