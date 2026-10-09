import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { Map } from '@common/interfaces/map.interface';
import { GameTypeLabelPipe } from '@app/pipes/game-type-label.pipe';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, takeUntil } from 'rxjs';
import { gameModeLabel } from '@app/utils/game-mode-label.util';

@Component({
    selector: 'app-map',
    imports: [CommonModule, MatIconModule, DestructiveDialogComponent, AlertComponent, TranslatePipe, GameTypeLabelPipe],
    templateUrl: './map.component.html',
    styleUrl: './map.component.scss',
})
export class MapComponent implements OnInit, OnDestroy {
    @Input() map!: Map;
    @Output() toggle = new EventEmitter<string>();
    @Output() delete = new EventEmitter<string>();

    showDialog = false;
    alertMessage: AlertMessage | null = null;
    alertType: AlertType = AlertType.Error;

    private destroy$ = new Subject<void>();

    constructor(
        private mapStorageService: MapStorageService,
        private router: Router,
        private alertService: AlertService,
    ) {}

    ngOnInit(): void {
        this.alertService.alertMessage$.pipe(takeUntil(this.destroy$)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntil(this.destroy$)).subscribe((type) => (this.alertType = type));
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    onToggle(): void {
        this.toggle.emit(this.map._id);
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }

    onDelete(): void {
        this.showDialog = true;
    }

    handleDialogOk() {
        this.showDialog = false;
        this.delete.emit(this.map._id);
    }

    handleDialogCancel() {
        this.showDialog = false;
    }

    onMapClick() {
        this.mapStorageService.fetchMap(this.map._id).subscribe({
            next: () => {
                sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
                this.router.navigate([`/edition/${this.map._id}`]);
            },
            error: () => {
                this.alertService.showAlert(AlertMessage.MapNotFound, AlertType.Error);
            },
        });
    }
}
