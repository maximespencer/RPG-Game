import { Component, DestroyRef, inject, OnDestroy, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { MapSocketService } from '@app/services/map-sockets/map-socket.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { gameModeLabel } from '@app/utils/game-mode-label.util';
import { MAX_PLAYERS_PER_BOARD_SIZE } from '@common/constants/max-players-by-board.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { Map } from '@common/interfaces/map.interface';
import { GameTypeLabelPipe } from '@app/pipes/game-type-label.pipe';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-visible-maps-list',
    imports: [AlertComponent, TranslatePipe, GameTypeLabelPipe],
    templateUrl: './visible-maps-list.html',
    styleUrl: './visible-maps-list.scss',
})
export class VisibleMapsComponent implements OnInit, OnDestroy {
    private readonly destroyRef = inject(DestroyRef);
    gameList: Map[] = [];
    alertMessage: AlertMessage | null = null;
    alertType: AlertType = AlertType.Info;

    constructor(
        private readonly gameListService: VisibleMapsService,
        private readonly socketService: MapSocketService,
        private readonly alertService: AlertService,
        private router: Router,
    ) {}

    ngOnInit(): void {
        this.alertService.alertMessage$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => (this.alertMessage = msg));
        this.alertService.alertType$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => (this.alertType = type));

        this.onFetchVisibleMaps();

        this.socketService
            .listenMapsUpdated()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((maps) => {
                this.gameList = maps.filter((map) => map.isVisible);
            });
    }

    ngOnDestroy(): void {
        this.socketService.disconnect();
    }

    goToForm(gameId: string, size: number) {
        sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
        const maxPlayers = MAX_PLAYERS_PER_BOARD_SIZE[size as BoardSize];
        this.router.navigate(['/creation/form', gameId, maxPlayers]);
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }

    private onFetchVisibleMaps() {
        this.gameListService
            .fetchVisibleMaps()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (maps) => {
                    this.gameList = maps;

                    if (maps.length === 0) {
                        this.alertService.showAlert(AlertMessage.NoMapsAvailable, AlertType.Info);
                    }
                },
                error: () => this.alertService.showAlert(AlertMessage.MapFetchError, AlertType.Error),
            });
    }
}
