import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { GameSocketService } from './game-socket.service';

describe('GameSocketService', () => {
  let service: GameSocketService;
  let mockSocketClientService: jasmine.SpyObj<SocketClientService>;

  beforeEach(() => {
    mockSocketClientService = jasmine.createSpyObj<SocketClientService>(
      'mockSocketClientService',
      ['onObservable', 'connect', 'disconnect', 'send', 'on', 'isSocketAlive']
    );

    TestBed.configureTestingModule({
      providers: [{ provide: SocketClientService, useValue: mockSocketClientService }],
    });

    service = TestBed.inject(GameSocketService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });


  it('should send abandon game event with roomId', () => {
    service.emitAbandonGame('room42');
    expect(mockSocketClientService.send).toHaveBeenCalledWith(GameEvents.AbandonGame, { roomId: 'room42' });
  });

  it('should call onObservable with GameEvents.AbandonGame', () => {
    service.onAbandonGame();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(GameEvents.AbandonGame);
  });

  it('should call onObservable with GameEvents.GameTerminated', () => {
    service.onGameTerminated();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(GameEvents.GameTerminated);
  });

  it('should call onObservable with CombatEvents.GameOver', () => {
    service.onGameOver();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(CombatEvents.GameOver);
  });

  it('should call onObservable with WaitingRoomEvents.PlayersUpdated', () => {
    service.onPlayersUpdated();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(WaitingRoomEvents.PlayersUpdated);
  });

  it('should call onObservable with GameEvents.GameOverCTF', () => {
    service.onGameOverCTF();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(GameEvents.GameOverCTF);
  });

  it('should resolve immediately if socket is alive', async () => {
    mockSocketClientService.isSocketAlive.and.returnValue(true);
    await service.connect();
    expect(mockSocketClientService.connect).not.toHaveBeenCalled();
  });

  it('should call disconnect on socketClientService', () => {
    service.disconnect();
    expect(mockSocketClientService.disconnect).toHaveBeenCalled();
  });

  it('should call connect when socket is not alive', async () => {
    mockSocketClientService.isSocketAlive.and.returnValue(false);
    service.connect();
    expect(mockSocketClientService.connect).toHaveBeenCalled();
  });

  describe('DebugMode events', () => {
    it('should call socketClientService.onObservable with GameEvents.DebugMode', () => {
      service.onDebugMode();
      expect(mockSocketClientService.onObservable)
        .toHaveBeenCalledWith(GameEvents.DebugMode);
    });

    it('should send debug mode event with correct roomId and newState', () => {
      const roomId = 'room1';
      const newState = true;

      service.emitDebugMode(roomId, newState);

      expect(mockSocketClientService.send)
        .toHaveBeenCalledWith(GameEvents.DebugMode, { roomId, newState });
    });
  });

  it('should call onObservable with BoardUpdated', () => {
    service.onBoardUpdated();
    expect(mockSocketClientService.onObservable).toHaveBeenCalledWith('BoardUpdated');
  });

});
