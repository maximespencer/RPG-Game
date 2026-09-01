import { TestBed } from '@angular/core/testing';
import { TurnCountdownPayload } from '@app/interfaces/turn-count-down-payload.interface';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MOCK_TIMER_TICK } from '@common/constants/time.consts';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { TimerTickPayload } from '@common/interfaces/timer-tick-payload.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { of } from 'rxjs';
import { TurnSocketService } from './turn-socket.service';

describe('TurnSocketService', () => {
  let service: TurnSocketService;
  let mockSocketClientService: jasmine.SpyObj<SocketClientService>;

  beforeEach(() => {
    mockSocketClientService = jasmine.createSpyObj('SocketClientService', [
      'onObservable',
      'send',
    ]);

    TestBed.configureTestingModule({
      providers: [
        TurnSocketService,
        { provide: SocketClientService, useValue: mockSocketClientService },
      ],
    });

    service = TestBed.inject(TurnSocketService);
    mockSocketClientService.onObservable.calls.reset();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('Observables', () => {
    it('onNextTurnCountdown should return observable from socketClient', (done) => {
      const mockPayload: TurnCountdownPayload = { nextPlayer: mockPlayers[0] };
      mockSocketClientService.onObservable.and.returnValue(of(mockPayload));

      service.onNextTurnCountdown().subscribe((payload) => {
        expect(payload).toEqual(mockPayload);
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(TurnEvents.NextTurnCountdown);
        done();
      });
    });

    it('onStartTurn should return observable from socketClient', (done) => {
      mockSocketClientService.onObservable.and.returnValue(of(TurnEvents.StartTurn));

      service.onStartTurn().subscribe(() => {
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(TurnEvents.StartTurn);
        done();
      });
    });

    it('onTimerTick should return observable from socketClient', (done) => {
      const mockPayload: TimerTickPayload = { remaining: MOCK_TIMER_TICK };
      mockSocketClientService.onObservable.and.returnValue(of(mockPayload));

      service.onTimerTick().subscribe((payload) => {
        expect(payload).toEqual(mockPayload);
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(TurnEvents.TimerTick);
        done();
      });
    });

    it('onTimerEnd should return an observable form socketClient', (done) => {
      mockSocketClientService.onObservable.and.returnValue(of(TurnEvents.TimerEnd));

      service.onTimerEnd().subscribe(() => {
        expect(mockSocketClientService.onObservable).toHaveBeenCalledWith(TurnEvents.TimerEnd);
        done();
      });
    });
  });

  describe('endTurn', () => {
    it('should send EndTurn event', () => {
      const mockRoomId = 'room1';
      service.endTurn(mockRoomId);

      expect(mockSocketClientService.send).toHaveBeenCalledWith(TurnEvents.EndTurn, mockRoomId);
    });
  });
});
