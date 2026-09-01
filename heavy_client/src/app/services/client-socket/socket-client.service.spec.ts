import { TestBed } from '@angular/core/testing';
import type { Socket } from 'socket.io-client';
import { SocketClientService } from './socket-client.service';

describe('SocketClientService', () => {
  let service: SocketClientService;
  let mockSocket: jasmine.SpyObj<Socket>;

  beforeEach(() => {
    mockSocket = jasmine.createSpyObj<Socket>('Socket', ['on', 'off', 'emit', 'disconnect'], {
      connected: false,
    });

    TestBed.configureTestingModule({
      providers: [SocketClientService],
    });

    service = TestBed.inject(SocketClientService);

    spyOn(service, 'connect').and.callFake(() => {
      service['socket'] = mockSocket;
      mockSocket.connected = true;
    });
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should report the socket is alive if connected', () => {
    service['socket'] = { connected: true } as Partial<Socket> as Socket;
    expect(service.isSocketAlive()).toBeTrue();
  });

  it('should report the socket is dead if not connected', () => {
    service['socket'] = { connected: false } as Partial<Socket> as Socket;
    expect(service.isSocketAlive()).toBeFalse();
  });

  it('should call disconnect() on the socket', () => {
    service['socket'] = mockSocket;
    service.disconnect();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });

  it('should call connect if socket is not alive when using on()', () => {
    const mockCallback = jasmine.createSpy('mockCallback');
    service.on('mockEvent', mockCallback);
    expect(service.connect).toHaveBeenCalled();
    expect(mockSocket.on).toHaveBeenCalledWith('mockEvent', mockCallback);
  });

  it('should call connect if socket is not alive when using onObservable()', (done) => {
    (mockSocket.on as jasmine.Spy).and.callFake(
      (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'mockStart') handler('mockStarted');
        return mockSocket;
      }
    );

    const mockObs = service.onObservable<string>('mockStart');
    mockObs.subscribe((mockData) => {
      expect(mockData).toBe('mockStarted');
      done();
    });

    expect(service.connect).toHaveBeenCalled();
  });

  it('should call socket.off when unsubscribed from onObservable', () => {
    service['socket'] = mockSocket;
    const mockObservable = service.onObservable('mockEvent');
    const mockSubscription = mockObservable.subscribe();
    mockSubscription.unsubscribe();
    expect(mockSocket.off).toHaveBeenCalledWith('mockEvent');
  });

  it('should call connect if socket is not alive when using send()', () => {
    const mockData = { name: 'mockName' };
    service.send('mockSendEvent', mockData);
    expect(service.connect).toHaveBeenCalled();
    expect(mockSocket.emit).toHaveBeenCalledWith('mockSendEvent', mockData);
  });

  it('should emit an event with send() and a callback', () => {
    const mockData = { name: 'mockName' };
    const mockCallback = jasmine.createSpy('mockCallback');
    service.send('mockScoreEvent', mockData, mockCallback);
    expect(service.connect).toHaveBeenCalled();
    expect(mockSocket.emit).toHaveBeenCalledWith('mockScoreEvent', mockData, mockCallback);
  });
});
