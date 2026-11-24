import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { merge, Observable } from 'rxjs';

// Uses the app's shared socket: a private connection here was one more socket per page, never identified.
@Injectable({
  providedIn: 'root'
})
export class MapSocketService {
  constructor(private readonly socketClient: SocketClientService) {}

  onMapsChanged(): Observable<void> {
    // A preview may finish while the connection is down. Reload authoritative state on
    // connection as well, since Socket.IO does not replay the missed notification.
    return merge(
      this.socketClient.onObservable<void>(MapEvents.Changed),
      this.socketClient.onObservable<void>('connect'),
    );
  }
}
