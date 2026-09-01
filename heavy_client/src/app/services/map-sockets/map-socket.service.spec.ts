import { TestBed } from '@angular/core/testing';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { MapSocketService } from './map-socket.service';

describe('MapSocketService', () => {
  let service: MapSocketService;
  interface FakeSocket {
    on: <T extends unknown[]>(event: string, callback: (...args: T) => void) => FakeSocket;
    off: (event: string) => void;
    disconnect: () => void;
  }

  let mockSocket: FakeSocket;

  beforeEach(() => {
    mockSocket = {
      on: jasmine.createSpy('on').and.callFake((event, callback) => {
        if (event === 'mapsUpdated') {
          callback([
            { id: '1', name: 'Map1', description: '', size: BoardSize.Large, mode: GameType.Classic, image: '', isVisible: true, lastModified: '' }
          ]);
        }
        return mockSocket;
      }),
      off: jasmine.createSpy('off'),
      disconnect: jasmine.createSpy('disconnect')
    };

    TestBed.configureTestingModule({});
    service = TestBed.inject(MapSocketService);
    (service as unknown as { socket: FakeSocket }).socket = mockSocket;
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should disconnect socket', () => {
    service.disconnect();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });

  it('should listen to mapsUpdated event', (done) => {
    service.listenMapsUpdated().subscribe((maps) => {
      expect(maps.length).toBe(1);
      expect(maps[0].name).toBe('Map1');
      expect(mockSocket.on).toHaveBeenCalledWith('mapsUpdated', jasmine.any(Function));
      done();
    });
  });

  it('should remove listeners when unsubscribed', () => {
    const subscription = service.listenMapsUpdated().subscribe();

    subscription.unsubscribe();

    expect(mockSocket.off).toHaveBeenCalledWith('mapsUpdated');
    expect(mockSocket.off).toHaveBeenCalledWith('connect_error');
    expect(mockSocket.off).toHaveBeenCalledWith('error');
  });
});
