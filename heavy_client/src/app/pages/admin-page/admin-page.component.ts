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
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { EditorPopupService } from '@app/services/editor-popup/editor-popup.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { MapState } from '@common/enums/map-state.enum';
import { Map } from '@common/interfaces/map.interface';
import { catchError, EMPTY, map as mapResponse, merge, Subject, switchMap, takeUntil } from 'rxjs';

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
    private currentUserId: string | null = null;
    private readonly refresh$ = new Subject<boolean>();

    constructor(
        private adminService: AdminService,
        private editorPopupService: EditorPopupService,
        private alertService: AlertService,
        private socketService: MapSocketService,
        private authState: AuthStateService,
    ) {}

    ngOnInit() {
        this.alertService.alertMessage$.pipe(takeUntil(this.destroy$)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntil(this.destroy$)).subscribe((type) => (this.alertType = type));

        this.authState.currentUser$.pipe(takeUntil(this.destroy$)).subscribe((user) => (this.currentUserId = user?.id ?? null));

        // 3.6.2.23–25: the server only says "something changed"; the list is refetched with our own filter.
        // Initial loads and live updates share cancellation: a slow initial response must not
        // replace a completed preview with its placeholder after the live refresh has finished.
        merge(this.socketService.onMapsChanged().pipe(mapResponse(() => false)), this.refresh$)
            .pipe(
                switchMap((showFeedback) => this.adminService.fetchManageableMaps().pipe(
                    mapResponse((maps) => ({ maps, showFeedback })),
                    catchError(() => {
                        if (showFeedback) this.alertService.showAlert(AlertMessage.MapFetchError, AlertType.Error);
                        return EMPTY;
                    }),
                )),
                takeUntil(this.destroy$),
            )
            .subscribe(({ maps, showFeedback }) => {
                this.maps = maps;
                if (!showFeedback) return;
                if (maps.length === 0) {
                    this.alertService.showAlert(AlertMessage.NoMapsAvailable, AlertType.Info);
                } else {
                    setTimeout(() => this.alertService.clearAlert(), TIMEOUT_DURATION);
                }
            });
        this.onFetchMaps();
    }

    ngOnDestroy() {
        this.destroy$.next();
        this.destroy$.complete();
    }

    onFetchMaps() {
        this.refresh$.next(true);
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
                error: (error: Error) => this.handleActionError(error, AlertMessage.MapDeleteError),
            });
    }

    isOwner(map: Map): boolean {
        return map.ownerId !== null && map.ownerId === this.currentUserId;
    }

    onStateChange({ id, state }: { id: string; state: MapState }) {
        this.adminService
            .setMapState(id, state)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: (updated) => {
                    this.maps = this.maps.map((map) => (map._id === id ? { ...map, state: updated.state } : map));
                    this.alertService.showAlert(AlertMessage.MapStateUpdated, AlertType.Success);
                },
                error: (error: Error) => this.handleActionError(error, AlertMessage.MapStateError),
            });
    }

    // The copy is private and ours, so it shows up in our list on the refetch.
    onDuplicateMap(id: string) {
        this.adminService
            .duplicateMap(id)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
                next: () => {
                    this.alertService.showAlert(AlertMessage.MapDuplicated, AlertType.Success);
                    this.refreshMaps();
                },
                error: (error: Error) => this.handleActionError(error, AlertMessage.MapDuplicateError),
            });
    }

    deleteMapById(id: string) {
        this.maps = this.maps.filter((map) => map._id !== id);
    }

    onCreateNew() {
        this.editorPopupService.openDialog();
    }

    // Live refresh: no « no maps » / clear-alert side effects, so it never stomps on an action's alert.
    private refreshMaps() {
        this.refresh$.next(false);
    }

    // The list may be stale (the map changed state or vanished meanwhile): explain, then resync.
    private handleActionError(error: Error, fallback: AlertMessage) {
        const messages: Partial<Record<string, AlertMessage>> = {
            [MapErrorResponses.Forbidden]: AlertMessage.MapForbidden,
            [MapErrorResponses.MapNotFound]: AlertMessage.MapNotFound,
            [MapErrorResponses.MapAlreadyDeleted]: AlertMessage.MapAlreadyDeleted,
        };
        this.alertService.showAlert(messages[error.message] ?? fallback, AlertType.Error);
        this.refreshMaps();
    }
}
