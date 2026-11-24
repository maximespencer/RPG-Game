import { NgZone } from '@angular/core';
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
    // `active` is a readonly getter on the real Socket type, so createSpyObj's base
    // properties (which would define it the same way) can't be reassigned later.
    // Redefine it here as a plain writable property so tests can toggle it freely.
    Object.defineProperty(mockSocket, 'active', { value: false, writable: true, configurable: true });

    TestBed.configureTestingModule({
      providers: [SocketClientService],
    });

    service = TestBed.inject(SocketClientService);

    spyOn(service, 'connect').and.callFake(() => {
      service['socket'] = mockSocket;
      mockSocket.connected = true;
      (mockSocket as unknown as { active: boolean }).active = true;
    });
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should report the socket is alive while it is active, even before the handshake finishes', () => {
    service['socket'] = { active: true, connected: false } as Partial<Socket> as Socket;
    expect(service.isSocketAlive()).toBeTrue();
  });

  it('should report the socket is dead once it is no longer active (e.g. after an explicit disconnect)', () => {
    service['socket'] = { active: false, connected: false } as Partial<Socket> as Socket;
    expect(service.isSocketAlive()).toBeFalse();
  });

  it('should report the socket is dead when none has ever been created', () => {
    expect(service.isSocketAlive()).toBeFalse();
  });

  it('should not open a second connection when a method is called again before the first connection finishes handshaking', () => {
    (service.connect as jasmine.Spy).and.callFake(() => {
      service['socket'] = mockSocket;
      (mockSocket as { active: boolean }).active = true;
      // mockSocket.connected stays false here: a real socket.io connection is
      // "active" (subscribed to its manager) synchronously, well before the
      // network handshake actually completes.
    });

    service.send('first');
    service.send('second');
    service.on('third', jasmine.createSpy('mockCallback'));

    expect(service.connect).toHaveBeenCalledTimes(1);
  });

  it('should emit with an acknowledgement bounded by the given timeout', async () => {
    const timedSocket = jasmine.createSpyObj('TimedSocket', ['emitWithAck']);
    timedSocket.emitWithAck.and.resolveTo({ ok: true });
    const timeoutSpy = jasmine.createSpy('timeout').and.returnValue(timedSocket);
    (mockSocket as unknown as { timeout: jasmine.Spy }).timeout = timeoutSpy;

    const timeoutMs = 1234;
    await expectAsync(service.emitWithAck('event', { value: 1 }, timeoutMs)).toBeResolvedTo({ ok: true });

    expect(service.connect).toHaveBeenCalled();
    expect(timeoutSpy).toHaveBeenCalledWith(timeoutMs);
    expect(timedSocket.emitWithAck).toHaveBeenCalledWith('event', { value: 1 });
  });

  it('should call disconnect() on the socket', () => {
    service['socket'] = mockSocket;
    service.disconnect();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });

  it('should not throw when disconnect() is called before the socket has ever connected', () => {
    expect(() => service.disconnect()).not.toThrow();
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

  it('delivers observable events inside Angular even if the transport callback runs outside it', () => {
    let insideAngular = false;
    service.onObservable('maps.changed').subscribe(() => { insideAngular = NgZone.isInAngularZone(); });
    const handler = (mockSocket.on as jasmine.Spy).calls.mostRecent().args[1];

    TestBed.inject(NgZone).runOutsideAngular(() => handler());

    expect(insideAngular).toBeTrue();
  });

  it('should call socket.off with only the handler it registered when unsubscribed from onObservable', () => {
    service['socket'] = mockSocket;
    const mockObservable = service.onObservable('mockEvent');
    const mockSubscription = mockObservable.subscribe();
    mockSubscription.unsubscribe();

    const registeredHandler = (mockSocket.on as jasmine.Spy).calls.mostRecent().args[1];
    expect(mockSocket.off).toHaveBeenCalledWith('mockEvent', registeredHandler);
  });

  it('should not remove another listener for the same event when one subscription unsubscribes', () => {
    service['socket'] = mockSocket;
    const firstObservable = service.onObservable('sharedEvent');
    const secondObservable = service.onObservable('sharedEvent');
    const firstSubscription = firstObservable.subscribe();
    secondObservable.subscribe();

    firstSubscription.unsubscribe();

    const firstHandler = (mockSocket.on as jasmine.Spy).calls.all()[0].args[1];
    const secondHandler = (mockSocket.on as jasmine.Spy).calls.all()[1].args[1];
    expect(mockSocket.off).toHaveBeenCalledWith('sharedEvent', firstHandler);
    expect(mockSocket.off).not.toHaveBeenCalledWith('sharedEvent', secondHandler);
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
