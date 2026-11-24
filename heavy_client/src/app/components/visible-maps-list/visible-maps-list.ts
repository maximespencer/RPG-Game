import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { MapStateBadgeComponent } from '@app/components/map-state-badge/map-state-badge.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { GameTypeLabelPipe } from '@app/pipes/game-type-label.pipe';
import { AlertService } from '@app/services/alert/alert.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { gameModeLabel } from '@app/utils/game-mode-label.util';
import { MAX_PLAYERS_PER_BOARD_SIZE } from '@common/constants/max-players-by-board.consts';
import { MAP_PREVIEW_PLACEHOLDER } from '@common/constants/map-preview.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { Map } from '@common/interfaces/map.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, EMPTY, map as mapResponse, merge, Subject, switchMap } from 'rxjs';

@Component({
    selector: 'app-visible-maps-list',
    imports: [AlertComponent, DestructiveDialogComponent, MapStateBadgeComponent, TranslatePipe, GameTypeLabelPipe, MatProgressSpinnerModule],
    templateUrl: './visible-maps-list.html',
    styleUrl: './visible-maps-list.scss',
})
export class VisibleMapsComponent implements OnInit {
    private readonly destroyRef = inject(DestroyRef);
    private readonly refresh$ = new Subject<boolean>();
    gameList: Map[] = [];
    alertMessage: AlertMessage | null = null;
    alertType: AlertType = AlertType.Info;
    protected readonly gameAccess = GameAccess;
    protected readonly previewPlaceholder = MAP_PREVIEW_PLACEHOLDER;
    protected pendingMap: { gameId: string; size: number } | null = null;

    constructor(
        private readonly gameListService: VisibleMapsService,
        private readonly socketService: MapSocketService,
        private readonly alertService: AlertService,
        private router: Router,
    ) {}

    ngOnInit(): void {
        this.alertService.alertMessage$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => (this.alertType = type));

        // 3.6.2.26. No disconnect on destroy: the socket is shared with chat and presence.
        // Include the initial request so its placeholder cannot overwrite a newer preview.
        merge(this.socketService.onMapsChanged().pipe(mapResponse(() => false)), this.refresh$)
            .pipe(
                switchMap((showFeedback) => this.gameListService.fetchPlayableMaps().pipe(
                    mapResponse((maps) => ({ maps, showFeedback })),
                    catchError(() => {
                        if (showFeedback) this.alertService.showAlert(AlertMessage.MapFetchError, AlertType.Error);
                        return EMPTY;
                    }),
                )),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ maps, showFeedback }) => {
                this.gameList = maps;
                if (showFeedback && maps.length === 0) {
                    this.alertService.showAlert(AlertMessage.NoMapsAvailable, AlertType.Info);
                }
            });
        this.onFetchVisibleMaps();
    }

    protected askForAccess(gameId: string, size: number): void {
        this.pendingMap = { gameId, size };
    }

    protected goToForm(access: GameAccess): void {
        if (!this.pendingMap) return;

        sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
        const { gameId, size } = this.pendingMap;
        const maxPlayers = MAX_PLAYERS_PER_BOARD_SIZE[size as BoardSize];
        this.pendingMap = null;
        this.router.navigate(['/creation/form', gameId, maxPlayers], { queryParams: { access } });
    }

    protected cancelAccessSelection(): void {
        this.pendingMap = null;
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }

    private onFetchVisibleMaps() {
        this.refresh$.next(true);
    }
}
