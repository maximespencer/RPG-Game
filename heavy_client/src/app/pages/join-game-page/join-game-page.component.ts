import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { AlertComponent } from '@app/components/alert/alert.component';
import { DestructiveDialogComponent } from '@app/components/destructive-dialog/destructive-dialog.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { AlertMessage } from '@app/enums/alert/alert-message.enum';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { AlertService } from '@app/services/alert/alert.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DropInOutcome, JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { gameModeLabel } from '@app/utils/game-mode-label.util';
import { Game } from '@common/interfaces/game.interface';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
import { Player } from '@common/interfaces/player.interface';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
    selector: 'app-join-game-page',
    imports: [PageHeaderComponent, CommonModule, AlertComponent, DestructiveDialogComponent, TranslatePipe, MatIconModule],
    templateUrl: './join-game-page.component.html',
    styleUrl: './join-game-page.component.scss',
})
export class JoinGamePageComponent implements OnInit {
    availableGames: JoinableGame[] = [];
    // The empty-list message waits for the first answer, so it does not flash while loading.
    protected hasLoadedGames = false;
    private destroyRef = inject(DestroyRef);
    private readonly gameCoordinator = inject(GameCoordinatorService);
    private readonly walletStore = inject(WalletStoreService);
    // One drop-in request at a time: its answer decides where to go.
    private isDropInPending = false;
    private isEntryCheckPending = false;

    protected alertMessage: AlertMessage | null = null;
    protected alertType: AlertType = AlertType.Info;
    // A game with an entry price, waiting for the player to confirm they pay it.
    protected pendingEntry: { game: Game; isDropIn: boolean } | null = null;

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
                    this.hasLoadedGames = true;
                },
                error: (err) => this.alertService.showAlert(err.message, AlertType.Error),
            });
    }

    // A started game is joined straight into the game (drop-in), not through the waiting room. Someone
    // who dropped out of it goes back in as they were; anyone else makes a character first.
    joinRoom(game: JoinableGame): void {
        // A full game stays listed (3.5.1.5) but cannot be joined.
        if (game.isFull || this.isEntryCheckPending || this.isDropInPending) return;
        this.isEntryCheckPending = true;
        this.joinGameSocketService
            .checkEntry(game.roomId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((result) => {
                this.isEntryCheckPending = false;
                if (result.type === 'allowed') this.joinApprovedRoom(game);
                else if (result.type === 'refused') this.alertService.showAlert(result.message as AlertMessage, AlertType.Error);
            });
    }

    private joinApprovedRoom(game: JoinableGame): void {
        if (!game.hasStarted) {
            this.askToPay(game, false);
            return;
        }
        if (this.isDropInPending) return;
        this.isDropInPending = true;
        this.joinGameSocketService
            .requestDropIn(game.roomId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((outcome) => this.handleDropInOutcome(game, outcome));
    }

    protected confirmEntry(): void {
        const pending = this.pendingEntry;
        this.pendingEntry = null;
        if (pending) this.goToForm(pending.game, pending.isDropIn);
    }

    protected cancelEntry(): void {
        this.pendingEntry = null;
    }

    protected activePlayers(game: Game) {
        return game.players.filter((player) => !game.hasStarted || player.isActive);
    }

    // The flagged organizer: once a game starts, its players are listed in turn order.
    protected organizerName(game: Game): string {
        return (game.players.find((player) => player.isOrganizer) ?? game.players[0])?.character?.characterName ?? '';
    }

    // One entry per seat: its player, or null for a free seat.
    protected seats(game: Game): (Player | null)[] {
        const players = this.activePlayers(game);
        return Array.from({ length: game.maxPlayers }, (_, seat) => players[seat] ?? null);
    }

    private handleDropInOutcome(game: Game, outcome: DropInOutcome): void {
        this.isDropInPending = false;
        if (outcome.type === 'accepted') {
            this.gameCoordinator.enterGameInProgress(outcome);
            this.router.navigate(['/game', outcome.game.roomId, outcome.game.mapId]);
        } else if (outcome.type === 'needsCharacter') {
            this.askToPay(game, true);
        } else {
            this.alertService.showAlert(outcome.message as AlertMessage, AlertType.Error);
        }
    }

    // The price is shown before anything is paid; the server debits it once the character is sent.
    private askToPay(game: Game, isDropIn: boolean): void {
        const entryFee = game.entryFee ?? 0;
        if (entryFee <= 0) {
            this.goToForm(game, isDropIn);
            return;
        }
        const balance = this.walletStore.balance();
        if (balance !== null && balance < entryFee) {
            this.alertService.showAlert('join.insufficientFunds' as AlertMessage, AlertType.Error);
            return;
        }
        this.pendingEntry = { game, isDropIn };
    }

    private goToForm(game: Game, isDropIn: boolean): void {
        this.router.navigate(['/join/form', game.roomId, game.maxPlayers], { queryParams: isDropIn ? { inProgress: true } : {} });
    }

    protected modeLabel(rawMode: string): string {
        return gameModeLabel(rawMode);
    }
}
