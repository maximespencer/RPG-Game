import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { Subject } from 'rxjs';
import { MapSocketService } from './map-socket.service';

describe('MapSocketService', () => {
  it('relays maps.changed from the shared socket', () => {
    const changes = new Subject<void>();
    const socket = jasmine.createSpyObj<SocketClientService>('SocketClientService', ['onObservable']);
    socket.onObservable.and.returnValue(changes.asObservable());
    TestBed.configureTestingModule({ providers: [{ provide: SocketClientService, useValue: socket }] });

    let received = 0;
    TestBed.inject(MapSocketService).onMapsChanged().subscribe(() => received++);
    changes.next();

    expect(socket.onObservable).toHaveBeenCalledWith(MapEvents.Changed);
    expect(received).toBe(1);
  });
});
