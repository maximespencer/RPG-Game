import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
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

    joinRoom(game: Game): void {
        this.router.navigate(['/join/form', game.roomId, game.maxPlayers]);
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }
}
