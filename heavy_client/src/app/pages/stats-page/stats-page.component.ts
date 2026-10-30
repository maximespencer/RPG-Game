import { NameColorPipe } from '@app/pipes/name-color.pipe';
import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { ActivatedRoute, Router } from '@angular/router';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { GAME_STATS_LABELS } from '@app/consts/stats/game-stats-columns-labels.consts';
import { PLAYER_STATS_LABELS } from '@app/consts/stats/player-stats-columns-labels.consts';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { GameStatsColumns } from '@app/enums/stats/game-stats-columns.consts';
import { PlayerStatsColumns } from '@app/enums/stats/player-stats-columns.consts';
import { TableColumns } from '@app/interfaces/table-columns.interface';
import { StatsService } from '@app/services/stats/stats.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-stats-page',
  imports: [PageHeaderComponent, MatIconModule, MatTableModule, MatSortModule, CommonModule, TranslatePipe, NameColorPipe],
  templateUrl: './stats-page.component.html',
  styleUrl: './stats-page.component.scss'
})
export class StatsPageComponent implements OnInit, AfterViewInit, OnDestroy {

  protected readonly gameStatsColumns: TableColumns[] = Object.values(GameStatsColumns).map(foundKey => ({
    key: foundKey,
    label: GAME_STATS_LABELS[foundKey as GameStatsColumns]
  }));
  protected readonly displayedGameStatsCol = this.gameStatsColumns.map(column => column.key);
  protected gameStatsData: MatTableDataSource<object>;

  protected readonly playerStatsColumns: TableColumns[] = Object.values(PlayerStatsColumns).map(foundKey => ({
    key: foundKey,
    label: PLAYER_STATS_LABELS[foundKey as PlayerStatsColumns]
  }));
  // The flag pickups column only shows for a CTF game (3.5.5.13).
  protected displayedPlayersStatsCol = this.playerStatsColumns.map(column => column.key);
  protected playerStatsData: MatTableDataSource<PlayerStats>;

  @ViewChild('playerSort') protected playerSort!: MatSort;

  protected roomId: string;
  private gameStats: GameStats;
  private subscription: Subscription = new Subscription();

  constructor(
    private readonly statsService: StatsService,
    private readonly router: Router,
    private route: ActivatedRoute,
    // The coins this game paid, sent by the server as the game ended.
    protected readonly wallet: WalletStoreService,
  ) {}

  // ==== LIFECYCLE HANDLERS ==== //

  ngOnInit() {
    this.setupListeners();
    this.retrieveGameStats();
  }

  ngAfterViewInit() {
    if (this.playerStatsData) {
      this.sortPlayerStats();
      this.playerStatsData.sort = this.playerSort;
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    sessionStorage.removeItem(SessionStorageKeys.PlayerName);
  }

  // ==== HTML TEMPLATE HELPERS ==== //

  protected goHome() {
    this.router.navigate(['/']);
  }

  protected getNumDefeats(element: PlayerStats): number {
    return this.statsService.getNumDefeats(element);
  }

  protected getPlayerVisitedTilePercent(element: PlayerStats): string {
    const totalTiles = this.gameStats.board.tiles.length;
    return this.statsService.getPlayerVisitedTilePercent(element, totalTiles);
  }

  private sortPlayerStats(): void {
    this.playerStatsData.sortingDataAccessor = (item: PlayerStats, property: string): string | number => {
      if (property === PlayerStatsColumns.NumDefeats) {
        return this.statsService.getNumDefeats(item);
      }
      if (property === PlayerStatsColumns.VisitedTilesPercent) {
        return item.visitedTiles.size;
      }
      return item[property as keyof PlayerStats] as string | number;
    };

    // Whatever the column sorted on, those who left the game stay at the bottom.
    const sortByColumn = this.playerStatsData.sortData;
    this.playerStatsData.sortData = (data: PlayerStats[], sort: MatSort): PlayerStats[] => {
      const sorted = sortByColumn(data, sort);
      return [...sorted.filter(stats => !stats.hasLeft), ...sorted.filter(stats => stats.hasLeft)];
    };
  }

  // ==== PAGE INITIALIZATION HANDLERS ==== //

  private setupListeners(): void {
    this.subscription.add(
      this.statsService.onGetStats().subscribe(({ gameStats }) => {
        this.gameStats = gameStats;
        this.setUpStats();
      })
    );
  }

  private retrieveGameStats(): void {
    const roomId = this.route.snapshot.paramMap.get('roomId');
    if (roomId) {
      this.statsService.getStats(roomId);
      this.roomId = roomId;
    }
  }

  private setUpStats(): void {

    this.gameStatsData = new MatTableDataSource([this.statsService.transformGameStats(this.gameStats)]);
    this.playerStatsData = new MatTableDataSource(Array.from(this.gameStats.playersStats.values()));
    const isCtf = !!this.gameStats.flagHolders;
    this.displayedPlayersStatsCol = this.playerStatsColumns
      .map(column => column.key)
      .filter(key => isCtf || key !== PlayerStatsColumns.NumFlagPickups);

    if (this.playerSort) {
      this.sortPlayerStats();
      this.playerStatsData.sort = this.playerSort;
    }
  }
}