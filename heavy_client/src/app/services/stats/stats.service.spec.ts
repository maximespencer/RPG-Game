import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { ObjectItemService } from '@app/services/object-item-services/object-item.service';
import { TileService } from '@app/services/tile-service/tile.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { StatsSocketEvents } from '@common/enums/socket-events/stats-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { GameStats } from '@common/interfaces/game-stats.interface';
import { PlayerStats } from '@common/interfaces/player-stats.interface';
import { SerializedGameStats } from '@common/interfaces/stats-interfaces/serialized-game-stats.interface';
import { of } from 'rxjs';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { StatsService } from './stats.service';

describe('StatsService', () => {
  let service: StatsService;
  let mockTileService: jasmine.SpyObj<TileService>;
  let mockObjectItemService: jasmine.SpyObj<ObjectItemService>;
  let mockSocketManager: jasmine.SpyObj<SocketClientService>;

  const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Moon);

  beforeEach(() => {
    mockTileService = jasmine.createSpyObj('TileService', ['getNumTileTypeInArray']);
    mockObjectItemService = jasmine.createSpyObj('ObjectItemService', ['getNumObjectOnGameBoard']);
    mockSocketManager = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);

    TestBed.configureTestingModule({
      providers: [
        StatsService,
        { provide: TileService, useValue: mockTileService },
        { provide: ObjectItemService, useValue: mockObjectItemService },
        { provide: SocketClientService, useValue: mockSocketManager }
      ]
    });

    service = TestBed.inject(StatsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getStats', () => {
    it('should send stats request through socket', () => {
      const roomId = 'test-room-123';

      service.getStats(roomId);

      expect(mockSocketManager.send).toHaveBeenCalledWith(StatsSocketEvents.SendStats, roomId);
    });
  });

  describe('onGetStats', () => {
    it('should return observable with normalized game stats', (done) => {

      const nCombats = 5;
      const nVictories = 3;
      const nTotalLostHP = 10;
      const nTotalTakenHP = 5;
      const nTurns = 10;
      const nTeleportations = 2;

      const mockSerializedStats: SerializedGameStats = {
        roomId: '123',
        board: mockBoard,
        playersStats: [
          ['1', {
            player: { characterName: 'Alice', avatarSelected: { avatar: AvatarEnum.Avatar1, isTaken: true } },
            playerId: '1',
            nCombats,
            nVictories,
            nDraws: 0,
            nTotalLostHP,
            nTotalTakenHP,
            visitedTiles: ['0,0', '1,0']
          }]
        ],
        visitedTiles: ['0,0', '1,0', '2,0'],
        usedDoors: ['3,0', '4,0'],
        startTime: '2025-01-01T10:00:00.000Z',
        endTime: '2025-01-01T10:05:00.000Z',
        nTurns,
        nTeleportations,
        flagHolders: ['1', '2']
      };

      mockSocketManager.onObservable.and.returnValue(of({ gameStats: mockSerializedStats }));

      const expectedPlayersSize = 1;
      const expectedVisitedTilesSize = 3;
      const expectednDoorsSize = 2;
      const expectedFlagHolders = 2;

      service.onGetStats().subscribe(({ gameStats }) => {
        expect(gameStats.roomId).toBe('123');
        expect(gameStats.startTime).toBeInstanceOf(Date);
        expect(gameStats.endTime).toBeInstanceOf(Date);
        expect(gameStats.playersStats).toBeInstanceOf(Map);
        expect(gameStats.playersStats.size).toBe(expectedPlayersSize);
        expect(gameStats.visitedTiles).toBeInstanceOf(Set);
        expect(gameStats.visitedTiles.size).toBe(expectedVisitedTilesSize);
        expect(gameStats.usedDoors).toBeInstanceOf(Set);
        expect(gameStats.usedDoors.size).toBe(expectednDoorsSize);
        expect(gameStats.flagHolders).toBeInstanceOf(Set);
        expect(gameStats.flagHolders?.size).toBe(expectedFlagHolders);

        const playerStats = gameStats.playersStats.get('1');
        expect(playerStats?.visitedTiles).toBeInstanceOf(Set);
        expect(playerStats?.visitedTiles.size).toBe(expectedVisitedTilesSize - 1);

        done();
      });

      expect(mockSocketManager.onObservable).toHaveBeenCalledWith(StatsSocketEvents.SendStats);
    });

    it('should handle undefined flagHolders', (done) => {
      const mockSerializedStats: SerializedGameStats = {
        roomId: '123',
        board: mockBoard,
        playersStats: [],
        visitedTiles: [],
        usedDoors: [],
        startTime: '2025-01-01T10:00:00.000Z',
        endTime: '2025-01-01T10:05:00.000Z',
        nTurns: 10,
        flagHolders: undefined
      };

      mockSocketManager.onObservable.and.returnValue(of({ gameStats: mockSerializedStats }));

      service.onGetStats().subscribe(({ gameStats }) => {
        expect(gameStats.flagHolders).toBeUndefined();
        done();
      });
    });
  });

  describe('transformGameStats', () => {
    let mockGameStats: GameStats;

    const nTurns = 50;
    const nTeleportations = 3;

    beforeEach(() => {

      mockGameStats = {
        roomId: '123',
        board: mockBoard,
        visitedTiles: new Set<string>(['1-1', '2-2', '3-3']),
        usedDoors: new Set<string>(['4-4', '5-5']),
        startTime: new Date('2025-01-01T10:00:00'),
        endTime: new Date('2025-01-01T10:05:30'),
        nTurns,
        nTeleportations,
        flagHolders: new Set<string>(['player1', 'player2']),
        playersStats: new Map<string, PlayerStats>(),
      } as GameStats;
    });

    it('should show 0 teleportations as a count, and N/A only without teleportation tiles', () => {
      mockTileService.getNumTileTypeInArray.and.returnValue(0);

      expect(service.transformGameStats({ ...mockGameStats, nTeleportations: 0 })).toEqual(jasmine.objectContaining({ nTeleportations: '0' }));
      expect(service.transformGameStats({ ...mockGameStats, nTeleportations: undefined })).toEqual(
        jasmine.objectContaining({ nTeleportations: 'N/A' }),
      );
    });

    it('should transform game stats values correctly', () => {
      const nTotalDoors = 5;
      mockTileService.getNumTileTypeInArray.and.returnValue(nTotalDoors); // total 10 doors

      const transformed = service.transformGameStats(mockGameStats);

      expect(transformed).toEqual({
        time: '05:30',
        nTurns: '50',
        nTeleportations: '3',
        visitedTiles: '3.0%',
        usedDoors: '20.0%',
        nFlagHolders: '2'
      });
    });

    it('should handle no teleportations', () => {
      const nTotalDoors = 10;
      mockTileService.getNumTileTypeInArray.and.returnValue(nTotalDoors / 2); // total 10 doors

      mockGameStats.nTeleportations = undefined;
      const transformed = service.transformGameStats(mockGameStats);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((transformed as any).nTeleportations).toBe('N/A');
    });

    it('should handle no flagHolders', () => {
      const nTotalDoors = 10;
      mockTileService.getNumTileTypeInArray.and.returnValue(nTotalDoors / 2); // total 10 doors

      mockGameStats.flagHolders = undefined;
      const transformed = service.transformGameStats(mockGameStats);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((transformed as any).nFlagHolders).toBe('N/A');
    });

    it('should handle no doors', () => {
      mockTileService.getNumTileTypeInArray.and.returnValue(0);

      const transformed = service.transformGameStats(mockGameStats);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((transformed as any).usedDoors).toBe('N/A');
    });

    it('should calculate game duration correctly', () => {
      mockGameStats.startTime = new Date('2025-01-01T10:00:00');
      mockGameStats.endTime = new Date('2025-01-01T11:15:45');
      const transformed = service.transformGameStats(mockGameStats);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((transformed as any).time).toBe('75:45');
    });
    it('should call getNumTileTypeInArray for both door types', () => {
      const nDoors = 5;
      mockTileService.getNumTileTypeInArray.and.returnValue(nDoors);

      service.transformGameStats(mockGameStats);

      expect(mockTileService.getNumTileTypeInArray).toHaveBeenCalledWith(TileType.ClosedDoor, mockBoard.tiles);
      expect(mockTileService.getNumTileTypeInArray).toHaveBeenCalledWith(TileType.OpenedDoor, mockBoard.tiles);
    });

  });

  describe('getPercentVisitedTiles', () => {
    it('should calculate percentage correctly', () => {
      const visitedTiles = new Set(['1-1', '2-2', '3-3']);
      const percent = service.getPercentVisitedTiles(visitedTiles, mockBoard.tiles.length);

      expect(percent).toBe('3.0%');
    });

    it('should handle 0% visited tiles', () => {
      const visitedTiles = new Set([]);
      const percent = service.getPercentVisitedTiles(visitedTiles, mockBoard.tiles.length);

      expect(percent).toBe('0.0%');
    });
  });

  describe('getNumDefeats', () => {
    it('should calculate defeats correctly', () => {
      const combat = 10;
      const victories = 7;
      const draws = 2;
      const playerStats: PlayerStats = {
        nCombats: combat,
        nVictories: victories,
        nDraws: draws,
      } as PlayerStats;

      const nDefeats = service.getNumDefeats(playerStats);

      expect(nDefeats).toBe(combat - victories - draws);
    });

    it('should count missing draws as 0 instead of returning NaN', () => {
      const playerStats = { nCombats: 0, nVictories: 0 } as PlayerStats;

      expect(service.getNumDefeats(playerStats)).toBe(0);
    });
  });

  describe('getPlayerVisitedTilePercent', () => {
    it('should calculate player visited tile percentage', () => {
      const playerStats: PlayerStats = {
        visitedTiles: new Set(['1-1', '2-2', '3-3', '4-4', '5-5'])
      } as PlayerStats;

      const percent = service.getPlayerVisitedTilePercent(playerStats, mockBoard.tiles.length);

      expect(percent).toBe('5.0%');
    });
  });
});