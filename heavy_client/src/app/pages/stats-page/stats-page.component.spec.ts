/* eslint-disable max-lines */
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { PlayerStatsColumns } from '@app/enums/stats/player-stats-columns.consts';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { StatsService } from '@app/services/stats/stats.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { BehaviorSubject, Subject } from 'rxjs';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { StatsPageComponent } from './stats-page.component';
import { By } from '@angular/platform-browser';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

describe('StatsPageComponent', () => {
  let mockWalletStore: { rewardFor: jasmine.Spy };
  let component: StatsPageComponent;
  let fixture: ComponentFixture<StatsPageComponent>;
  let mockStatsService: jasmine.SpyObj<StatsService>;
  let routerSpy: jasmine.SpyObj<Router>;

  let onGetStatsSubject: Subject<{ gameStats: GameStats }>;

  function createMatSortStub(): MatSort {
    const sortChange = new Subject<void>();
    return {
      sortChange,
      active: '',
      direction: '',
      disableClear: false,
      sortables: new Map(),
      _stateChanges: new Subject<void>(),
      /** Eslint no empty function disabled for the next lines because we don't actually need to know the 
       * internal functionning of this method for tests since it comes from Angular Material
       */
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      register: () => {},
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      deregister: () => {},
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      sort: () => {}
    } as unknown as MatSort;
  }

  beforeEach(async () => {
    mockWalletStore = { rewardFor: jasmine.createSpy('rewardFor').and.returnValue(null) };
    mockStatsService = jasmine.createSpyObj('StatsService', [
      'transformGameStats',
      'getNumDefeats',
      'getPlayerVisitedTilePercent',
      'onGetStats',
      'getStats'
    ]);

    onGetStatsSubject = new Subject();
    mockStatsService.onGetStats.and.returnValue(onGetStatsSubject.asObservable());

    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    const routeStub = {
      snapshot: {
        paramMap: convertToParamMap({
          roomId: '123',
        }),
      },
    };

    await TestBed.configureTestingModule({
      imports: [StatsPageComponent],
      providers: [
        { provide: WalletStoreService, useValue: mockWalletStore },
        provideTranslateService(),
        { provide: StatsService, useValue: mockStatsService },
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: routeStub },
        { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
        { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StatsPageComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show the coins this game paid', () => {
    mockWalletStore.rewardFor.and.returnValue({ roomId: '123', amount: 50, isWinner: true });
    fixture.detectChanges();

    expect(mockWalletStore.rewardFor).toHaveBeenCalledWith('123');
    expect(fixture.nativeElement.querySelector('.reward-banner')).not.toBeNull();
  });

  it('should show no reward when the game paid nothing', () => {
    expect(fixture.nativeElement.querySelector('.reward-banner')).toBeNull();
  });

  it('should show the page in the active language', () => {
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { stats: { returnHome: 'Return home' } });
    translate.use('en');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.box-footer button').textContent.trim()).toBe('Return home');
  });

  describe('ngOnInit', () => {
    it('should call setupListeners and retrieveGameStats', () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(component, 'setupListeners');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(component, 'retrieveGameStats');

      component.ngOnInit();
      fixture.detectChanges();

      expect(component['setupListeners']).toHaveBeenCalled();
      expect(component['retrieveGameStats']).toHaveBeenCalled();
    });
  });

  describe('ngAfterViewInit', () => {
    let component2: StatsPageComponent;
    beforeEach(() => {

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      component2 = new StatsPageComponent(null as any, null as any, null as any, null as any); // to test only the typescript class without TestBed and Angular's DI system

      component2['playerStatsData'] = new MatTableDataSource<PlayerStats>([]);
      /** Eslint no empty function disabled for the next lines because we don't actually need to know the 
      * internal functionning of this method for tests since it comes from Angular Material
      */
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      component2['playerStatsData']._updateChangeSubscription = () => {};
      component2['playerSort'] = createMatSortStub();

      /** To spy on method */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any 
      spyOn<any>(component2, 'sortPlayerStats');
    });

    it('should assign playerSort to playerStatsData.sort', () => {
      component2.ngAfterViewInit();

      expect(component2['playerStatsData'].sort).toBe(component2['playerSort']);
    });

    it('should call sortPlayerStats', () => {
      component2.ngAfterViewInit();

      expect(component2['sortPlayerStats']).toHaveBeenCalled();
    });

    it('should not assign playerStatsData.sort and call sortPlayerStats if playerStatsDatat is undefined', () => {

      // to force undefined value 
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      component2['playerStatsData'] = undefined as any;

      component2.ngAfterViewInit();
      expect(component2['sortPlayerStats']).not.toHaveBeenCalled();
    });
  });

  describe('ngOnDestroy', () => {
    it('should unsubscribe from subscriptions', () => {
      spyOn(component['subscription'], 'unsubscribe');
      component.ngOnDestroy();
      expect(component['subscription'].unsubscribe).toHaveBeenCalled();
    });
    it('should clear session storage player name', () => {
      sessionStorage.setItem(SessionStorageKeys.PlayerName, 'TestPlayer');
      component.ngOnDestroy();
      expect(sessionStorage.getItem(SessionStorageKeys.PlayerName)).toBeNull();
    });
  });

  it('should make the account page Back lead home, not to this page the server will not fill again', () => {
    fixture.detectChanges();
    const header = fixture.debugElement.query(By.directive(PageHeaderComponent)).componentInstance as PageHeaderComponent;
    expect(header.accountBackHome).toBeTrue();
  });

  describe('goHome', () => {
    it('should navigate to home page', () => {
      component['goHome']();

      expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
    });
  });

  describe('getNumDefeats', () => {
    it('should call statsService.getNumDefeats', () => {
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const playerStats = MOCK_PLAYER_STATS_MAP.get('1')!;
      const numDefeats = 3;
      mockStatsService.getNumDefeats.and.returnValue(numDefeats);

      const nDefeats = component['getNumDefeats'](playerStats);

      expect(mockStatsService.getNumDefeats).toHaveBeenCalledWith(playerStats);
      expect(nDefeats).toBe(numDefeats);
    });
  });

  describe('getPlayerVisitedTilePercent', () => {
    beforeEach(() => {
      component['gameStats'] = MOCK_GAME_STATS;
      mockStatsService.transformGameStats.and.returnValue({});
      component.ngOnInit();
      fixture.detectChanges();
    });

    it('should call statsService.getPlayerVisitedTilePercent ', () => {
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const playerStats = MOCK_PLAYER_STATS_MAP.get('1')!;
      const totalTiles = MOCK_GAME_STATS.board.tiles.length;
      mockStatsService.getPlayerVisitedTilePercent.and.returnValue('20%');

      const result = component['getPlayerVisitedTilePercent'](playerStats);

      expect(mockStatsService.getPlayerVisitedTilePercent).toHaveBeenCalledWith(playerStats, totalTiles);
      expect(result).toBe('20%');
    });
  });

  describe('sortPlayerStats', () => {
    const nDefeats = 3;
    beforeEach(() => {
      mockStatsService.transformGameStats.and.returnValue({});
      mockStatsService.getNumDefeats.and.returnValue(nDefeats);
      component['playerSort'] = createMatSortStub();
      /** Eslint no empty function disabled for the next lines because we don't actually need to know the 
    * internal functionning of this method for tests since it comes from Angular Material
    */
      component['playerStatsData'] = new MatTableDataSource<PlayerStats>([]);
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      component['playerStatsData']._updateChangeSubscription = () => {};
      component.ngAfterViewInit();
    });

    it('should set sortingDataAccessor on playerStatsData', () => {
      expect(component['playerStatsData'].sortingDataAccessor).toBeDefined();
    });

    it('should return number of defeats for NumDefeats', () => {
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const playerStats = MOCK_PLAYER_STATS_MAP.get('1')!;
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const accessor = component['playerStatsData'].sortingDataAccessor!;

      const result = accessor(playerStats, PlayerStatsColumns.NumDefeats);

      expect(mockStatsService.getNumDefeats).toHaveBeenCalledWith(playerStats);
      expect(result).toBe(nDefeats);
    });

    it('should return visited tiles size for VisitedTilesPercent column', () => {
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const playerStats = MOCK_PLAYER_STATS_MAP.get('1')!;
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const accessor = component['playerStatsData'].sortingDataAccessor!;

      const result = accessor(playerStats, PlayerStatsColumns.VisitedTilesPercent);

      expect(result).toBe(playerStats.visitedTiles.size);
    });

    it('should return property value for other columns', () => {
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const playerStats = MOCK_PLAYER_STATS_MAP.get('1')!;
      // eslint disabled because we know the mocks with this value exist
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const accessor = component['playerStatsData'].sortingDataAccessor!;

      const result = accessor(playerStats, PlayerStatsColumns.NumCombats);

      expect(result).toBe(playerStats.nCombats);
    });

    it('should keep the players who left at the bottom whatever the column sorted on', () => {
      const stats = (playerId: string, nCombats: number, hasLeft?: boolean) => ({ playerId, nCombats, hasLeft }) as PlayerStats;
      const sort = { active: PlayerStatsColumns.NumCombats, direction: 'desc' } as MatSort;

      const [few, many, most] = [0, 1, 2];
      const result = component['playerStatsData'].sortData([stats('left', most, true), stats('a', few), stats('b', many)], sort);

      expect(result.map(row => row.playerId)).toEqual(['b', 'a', 'left']);
    });
  });

  describe('setupListeners', () => {
    it('should subscribe to onGetStats and set stats', () => {
      mockStatsService.transformGameStats.and.returnValue({});

      /** Any used to spy on private method */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(component, 'setUpStats');

      component['setupListeners']();

      onGetStatsSubject.next({ gameStats: MOCK_GAME_STATS });

      expect(mockStatsService.onGetStats).toHaveBeenCalled();
      expect(component['gameStats']).toEqual(MOCK_GAME_STATS);
      expect(component['setUpStats']).toHaveBeenCalled();
    });
  });

  describe('retrieveGameStats', () => {
    it('should retrieve roomId from page url', () => {
      mockStatsService.getStats = jasmine.createSpy('getStats');

      component['retrieveGameStats']();

      expect(component['roomId']).toBe('123');
    });

    it('should call getStats if roomId defined', () => {
      mockStatsService.getStats.and.returnValue();

      component['retrieveGameStats']();

      expect(mockStatsService.getStats).toHaveBeenCalledWith('123');
      expect(component['roomId']).toBe('123');
    });
  });

  describe('setupStats', () => {
    beforeEach(() => {
      onGetStatsSubject = new Subject();
      mockStatsService.onGetStats.and.returnValue(onGetStatsSubject.asObservable());

      component['gameStats'] = MOCK_GAME_STATS;
      mockStatsService.transformGameStats.and.returnValue({
        roomId: '123',
        nTurns: 10
      });

      const nDefeats = 3;

      mockStatsService.getNumDefeats.and.returnValue(nDefeats);
      mockStatsService.getPlayerVisitedTilePercent.and.returnValue('20%');

      component['playerStatsData'] = new MatTableDataSource<PlayerStats>([]);
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      component['playerStatsData']._updateChangeSubscription = () => {};
      component['playerSort'] = createMatSortStub();

      component.ngOnInit();
      fixture.detectChanges();
    });

    it('should set gameStats Data', () => {
      component['setUpStats']();

      expect(component['gameStatsData']).toBeDefined();
      expect(mockStatsService.transformGameStats).toHaveBeenCalledWith(MOCK_GAME_STATS);
    });

    it('should set playerStatstData', () => {
      component['setUpStats']();

      expect(component['playerStatsData']).toBeDefined();
      expect(component['playerStatsData'].data.length).toBe(MOCK_PLAYER_STATS_MAP.size);
      expect(component['playerStatsData'].data).toEqual(Array.from(MOCK_GAME_STATS.playersStats.values()));
    });

    it('should show 0 draws, not an empty cell, when the server sends no nDraws', () => {
      const stats = Array.from(MOCK_GAME_STATS.playersStats.values()).map(playerStats => {
        const withoutDraws: Partial<PlayerStats> = { ...playerStats };
        delete withoutDraws.nDraws;
        return withoutDraws as PlayerStats;
      });
      component['gameStats'] = { ...MOCK_GAME_STATS, playersStats: new Map(stats.map(s => [s.playerId, s])) };
      component['setUpStats']();
      fixture.detectChanges();

      const drawIndex = component['displayedPlayersStatsCol'].indexOf(PlayerStatsColumns.NumDraws);
      const firstRow: HTMLElement = fixture.nativeElement.querySelectorAll('tr.mat-mdc-row')[1];
      expect(firstRow.querySelectorAll('td')[drawIndex].textContent?.trim()).toBe('0');
    });

    it('should show the flag pickups column in a CTF game only (3.5.5.13)', () => {
      component['setUpStats']();
      expect(component['displayedPlayersStatsCol']).toContain('nFlagPickups');
      component['gameStats'] = { ...MOCK_GAME_STATS, flagHolders: undefined };
      component['setUpStats']();
      expect(component['displayedPlayersStatsCol']).not.toContain('nFlagPickups');
    });

    it('should sort player data', () => {
      /** Any used to spy on private method */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(component, 'sortPlayerStats');

      component['setUpStats']();

      expect(component['sortPlayerStats']).toHaveBeenCalled();
      expect(component['playerStatsData'].sort).toBe(component['playerSort']);
    });

    it('should not sort player data if playerSort is undefined', () => {
      /** Any used to make playerSort undefined even if it is not explicitly a possible type */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      component['playerSort'] = undefined as any;
      /** Any used to spy on private method */
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(component, 'sortPlayerStats');

      component['setUpStats']();

      expect(component['sortPlayerStats']).not.toHaveBeenCalled();
    });
  });
});

const MOCK_PLAYER_STATS_MAP = new Map<string, PlayerStats>([
  ['1', {
    player: { characterName: 'Alice', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
    playerId: '1',
    nCombats: 8,
    nVictories: 3,
    nDraws: 0,
    nTotalLostHP: 12,
    nTotalTakenHP: 8,
    visitedTiles: new Set(['0,0', '1,0', '2,1'])
  }],
  ['2', {
    player: { characterName: 'Bob', avatarSelected: { avatar: AvatarEnum.Avatar2, isTaken: true } },
    playerId: '2',
    nCombats: 4,
    nVictories: 1,
    nDraws: 0,
    nTotalLostHP: 15,
    nTotalTakenHP: 10,
    visitedTiles: new Set(['0,1', '1,1', '2,2'])
  }],
  ['3', {
    player: { characterName: 'Charlie', avatarSelected: { avatar: AvatarEnum.Avatar3, isTaken: true } },
    playerId: '3',
    nCombats: 6,
    nVictories: 4,
    nDraws: 0,
    nTotalLostHP: 20,
    nTotalTakenHP: 12,
    visitedTiles: new Set(['1,0', '1,1', '2,0'])
  }],
  ['4', {
    player: { characterName: 'Diana', avatarSelected: { avatar: AvatarEnum.Avatar4, isTaken: true } },
    playerId: '4',
    nCombats: 3,
    nVictories: 1,
    nDraws: 0,
    nTotalLostHP: 8,
    nTotalTakenHP: 5,
    visitedTiles: new Set(['0,0', '0,1', '1,0'])
  }],
  ['5', {
    player: { characterName: 'Evan', avatarSelected: { avatar: AvatarEnum.Avatar5, isTaken: true } },
    playerId: '5',
    nCombats: 7,
    nVictories: 5,
    nDraws: 0,
    nTotalLostHP: 18,
    nTotalTakenHP: 14,
    visitedTiles: new Set(['2,0', '2,1', '2,2'])
  }],
  ['6', {
    player: { characterName: 'Fiona', avatarSelected: { avatar: AvatarEnum.Avatar6, isTaken: true } },
    playerId: '6',
    nCombats: 10,
    nVictories: 0,
    nDraws: 0,
    nTotalLostHP: 6,
    nTotalTakenHP: 3,
    visitedTiles: new Set(['0,2', '1,2'])
  }]
]);

const MOCK_GAME_STATS: GameStats = {
  roomId: '123',
  board: makeGameBoard(BoardSize.Small, TileType.Moon),
  playersStats: MOCK_PLAYER_STATS_MAP,
  startTime: new Date(),
  endTime: new Date(),
  nTurns: 10,
  visitedTiles: new Set(['0,3', '6,2']),
  usedDoors: new Set(['0,1', '1,2']),
  nTeleportations: 3,
  flagHolders: new Set(['1', '3'])
};