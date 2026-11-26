import { Component, inject, Input, ViewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { UserBadgeComponent } from '@app/components/user-badge/user-badge.component';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-page-header',
    imports: [DestructiveDialogComponent, MatIconModule, UserBadgeComponent, TranslatePipe],
    templateUrl: './page-header.component.html',
    styleUrls: ['./page-header.component.scss'],
})
export class PageHeaderComponent {
    private router = inject(Router);

    @Input() title: string = '';
    @Input() returnPath: string = '/';
    @Input() returnFn?: () => void;
    @Input() warnMessage: string = '';
    @Input() buttonMessage?: string = 'common.back';
    @Input() rightSideContent: string = '';
    @Input() showUserBadge: boolean = false;
    @Input() beforeLeave?: () => void;
    @Input() leaveWarning = '';
    @Input() accountBackHome = false;

    @ViewChild(UserBadgeComponent) userBadge?: UserBadgeComponent;

    showDialog = false;

    onReturn(): void {
        if (this.warnMessage) {
            this.showDialog = true;
        } else {
            this.executeReturn();
        }
    }

    handleDialogOk(): void {
        this.showDialog = false;
        sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
        this.executeReturn();
    }

    handleDialogCancel(): void {
        this.showDialog = false;
    }

    private executeReturn(): void {
        if (this.returnFn) {
            this.returnFn();
        }
        // By URL so a return path can carry query parameters (the account page returning to a character form).
        this.router.navigateByUrl(this.returnPath);
    }
}
