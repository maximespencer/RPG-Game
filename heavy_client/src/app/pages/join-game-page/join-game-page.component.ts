import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DropInOutcome, JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { gameModeLabel } from '@app/utils/game-mode-label.util';
import { Game } from '@common/interfaces/game.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-join-game-page',
    imports: [PageHeaderComponent, CommonModule, AlertComponent, TranslatePipe],
    templateUrl: './join-game-page.component.html',
    styleUrl: './join-game-page.component.scss',
})
export class JoinGamePageComponent implements OnInit {
    availableGames: Game[] = [];
    private destroyRef = inject(DestroyRef);
    private readonly gameCoordinator = inject(GameCoordinatorService);
    // One drop-in request at a time: its answer decides where to go.
    private isDropInPending = false;

    protected alertMessage: AlertMessage | null = null;
    protected alertType: AlertType = AlertType.Info;

    constructor(
        private readonly router: Router,
        private readonly joinGameSocketService: JoinGameSocketService,
        private readonly alertService: AlertService,
    ) {}

    ngOnInit(): void {
        this.alertService.alertMessage$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => (this.alertMessage = msg));

        this.alertService.alertType$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => (this.alertType = type));

        this.joinGameSocketService
            .getUnlockedGames()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (games) => {
                    this.availableGames = games;
                    if (games.length === 0) {
                        this.alertService.showAlert(AlertMessage.NoGames, AlertType.Info);
                    }
                },
                error: (err) => this.alertService.showAlert(err.message, AlertType.Error),
            });
    }

    // A started game is joined straight into the game (drop-in), not through the waiting room. Someone
    // who dropped out of it goes back in as they were; anyone else makes a character first.
    joinRoom(game: Game): void {
        if (!game.hasStarted) {
            this.router.navigate(['/join/form', game.roomId, game.maxPlayers], { queryParams: {} });
            return;
        }
        if (this.isDropInPending) return;
        this.isDropInPending = true;
        this.joinGameSocketService
            .requestDropIn(game.roomId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((outcome) => this.handleDropInOutcome(game, outcome));
    }

    protected activePlayers(game: Game) {
        return game.players.filter((player) => !game.hasStarted || player.isActive);
    }

    private handleDropInOutcome(game: Game, outcome: DropInOutcome): void {
        this.isDropInPending = false;
        if (outcome.type === 'accepted') {
            this.gameCoordinator.enterGameInProgress(outcome.game, outcome.player);
            this.router.navigate(['/game', outcome.game.roomId, outcome.game.mapId]);
        } else if (outcome.type === 'needsCharacter') {
            this.router.navigate(['/join/form', game.roomId, game.maxPlayers], { queryParams: { inProgress: true } });
        } else {
            this.alertService.showAlert(outcome.message as AlertMessage, AlertType.Error);
        }
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }
}
