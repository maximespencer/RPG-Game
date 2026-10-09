import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { MapComponent } from '@app/components/map/map.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { MapErrorResponses } from '@app/enums/map-error-reponses.enum';
import { AdminService } from '@app/services/admin/admin.service';
import { AlertService } from '@app/services/alert/alert.service';
import { EditorPopupService } from '@app/services/editor-popup/editor-popup.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { Map, MapVisibilityData } from '@common/interfaces/map.interface';
import { Subject, takeUntil } from 'rxjs';

@Component({
    selector: 'app-admin-page',
    imports: [CommonModule, MapComponent, RouterOutlet, AlertComponent, PageHeaderComponent],
    templateUrl: './admin-page.component.html',
    styleUrl: './admin-page.component.scss',
})
export class AdminPageComponent implements OnInit, OnDestroy {
    maps: Map[] = [];
    protected alertMessage: AlertMessage | null = null;
    protected alertType: AlertType = AlertType.Error;

    private destroy$ = new Subject<void>();

    constructor(
        private adminService: AdminService,
        private editorPopupService: EditorPopupService,
        private alertService: AlertService,
        private socketService: MapSocketService,
    ) {}

    ngOnInit() {
        this.alertService.alertMessage$.pipe(takeUntil(this.destroy$)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntil(this.destroy$)).subscribe((type) => (this.alertType = type));

        this.onFetchMaps();
        this.socketService
            .listenMapsUpdated()
            .pipe(takeUntil(this.destroy$))
            .subscribe((maps) => {
                this.maps = maps;
            });
    }

    ngOnDestroy() {
        this.destroy$.next();
        this.destroy$.complete();
    }

    onFetchMaps() {
        this.adminService
            .fetchMaps()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (maps) => {
                    this.maps = maps;

                    if (maps.length === 0) {
                        this.alertService.showAlert(AlertMessage.NoMapsAvailable, AlertType.Info);
                    } else {
                        setTimeout(() => this.alertService.clearAlert(), TIMEOUT_DURATION);
                    }
                },
                error: () => this.alertService.showAlert(AlertMessage.MapFetchError, AlertType.Error),
            });
    }

    onDeleteMap(id: string) {
        const mapPendingDeletion = this.maps.find((map) => map._id === id);

        if (!mapPendingDeletion) {
            this.alertService.showAlert(AlertMessage.MapDeleteError, AlertType.Error);
            return;
        }

        this.adminService
            .deleteMap(mapPendingDeletion._id)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.deleteMapById(id);
                    this.alertService.showAlert(AlertMessage.MapDeletedSuccess, AlertType.Success);
                },
                error: (error) => {
                    if (error.message === MapErrorResponses.MapAlreadyDeleted)
                        this.alertService.showAlert(AlertMessage.MapAlreadyDeleted, AlertType.Error);
                    else this.alertService.showAlert(AlertMessage.MapDeleteError, AlertType.Error);
                },
            });
    }

    onToggleVisibility(id: string) {
        const mapPendingChange = this.maps.find((map) => map._id === id);

        if (!mapPendingChange) {
            this.alertService.showAlert(AlertMessage.MapVisibilityError, AlertType.Error);
            return;
        }

        const data: MapVisibilityData = {
            _id: mapPendingChange._id,
            name: mapPendingChange.name,
            isVisible: !mapPendingChange.isVisible,
        };

        this.adminService
            .toggleMapVisibility(data)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.toggleById(id);
                    this.alertService.showAlert(AlertMessage.MapVisibilityUpdated, AlertType.Success);
                },
                error: (error) => {
                    if (error.message === MapErrorResponses.MapNotFound) this.alertService.showAlert(AlertMessage.MapNotFound, AlertType.Error);
                    else this.alertService.showAlert(AlertMessage.MapVisibilityError, AlertType.Error);
                },
            });
    }

    deleteMapById(id: string) {
        this.maps = this.maps.filter((map) => map._id !== id);
    }

    toggleById(id: string) {
        const map = this.maps.find((mapFound) => mapFound._id === id);
        if (map) {
            map.isVisible = !map.isVisible;
        }
    }

    onCreateNew() {
        this.editorPopupService.openDialog();
    }
}
