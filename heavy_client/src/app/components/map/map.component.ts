import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { MapStateBadgeComponent } from '@app/components/map-state-badge/map-state-badge.component';
import { MAP_STATE_DISPLAY, MAP_STATE_OPTIONS } from '@app/consts/map-state.consts';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { GameTypeLabelPipe } from '@app/pipes/game-type-label.pipe';
import { AlertService } from '@app/services/alert/alert.service';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { gameModeLabel } from '@app/utils/game-mode-label.util';
import { MAP_PREVIEW_PLACEHOLDER } from '@common/constants/map-preview.consts';
import { MapState } from '@common/enums/map-state.enum';
import { Map } from '@common/interfaces/map.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subject, takeUntil } from 'rxjs';

@Component({
    selector: 'app-map',
    imports: [
        CommonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        MatSelectModule,
        DestructiveDialogComponent,
        AlertComponent,
        MapStateBadgeComponent,
        TranslatePipe,
        GameTypeLabelPipe,
    ],
    templateUrl: './map.component.html',
    styleUrl: './map.component.scss',
})
export class MapComponent implements OnInit, OnDestroy {
    @Input() map!: Map;
    // Only the owner may change the state (3.6.2.1–4); everyone else sees a read-only badge.
    @Input() isOwner = false;
    @Output() stateChange = new EventEmitter<{ id: string; state: MapState }>();
    @Output() delete = new EventEmitter<string>();
    @Output() duplicate = new EventEmitter<string>();

    readonly stateOptions = MAP_STATE_OPTIONS;
    readonly stateDisplay = MAP_STATE_DISPLAY;
    readonly publicState = MapState.Public;
    protected readonly previewPlaceholder = MAP_PREVIEW_PLACEHOLDER;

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

    onStateSelected(state: MapState): void {
        if (state === this.map.state) return;
        this.stateChange.emit({ id: this.map._id, state });
    }

    onDuplicate(): void {
        this.duplicate.emit(this.map._id);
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

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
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
