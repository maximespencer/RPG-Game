import { Component, EventEmitter, Input, Output } from '@angular/core';
import { UserGameModeStatistics, UserStatisticsGameMode } from '@app/interfaces/user-game-statistics.interface';
import { TranslatePipe } from '@ngx-translate/core';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * SECONDS_PER_MINUTE;

@Component({
    selector: 'app-account-statistics-section',
    imports: [TranslatePipe],
    templateUrl: './account-statistics-section.component.html',
    styleUrl: './account-statistics-section.component.scss',
})
export class AccountStatisticsSectionComponent {
    @Input() statistics: UserGameModeStatistics[] = [];
    @Input() isLoading = false;
    @Input() loadFailed = false;
    @Output() retryRequested = new EventEmitter<void>();

    protected statisticsFor(mode: UserStatisticsGameMode): UserGameModeStatistics {
        return (
            this.statistics.find((entry) => entry.mode === mode) ?? {
                mode,
                gamesPlayed: 0,
                gamesWon: 0,
                averageGameLengthSeconds: 0,
            }
        );
    }

    protected formatDuration(totalSeconds: number): string {
        const safeSeconds = Math.max(0, Math.floor(totalSeconds));
        const hours = Math.floor(safeSeconds / SECONDS_PER_HOUR);
        const minutes = Math.floor((safeSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
        const seconds = safeSeconds % SECONDS_PER_MINUTE;
        return [hours, minutes, seconds].map((part) => part.toString().padStart(2, '0')).join(':');
    }
}
