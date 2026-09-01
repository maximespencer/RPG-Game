import { Injectable } from '@angular/core';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { Map } from '@common/interfaces/map.interface';
import { Observable } from 'rxjs';
import { io } from 'socket.io-client';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class MapSocketService {
  private socket = io(environment.serverUrl);

  listenMapsUpdated(): Observable<Map[]> {
    return new Observable(observer => {
      this.socket.on(MapEvents.MapsUpdated, (maps: Map[]) => observer.next(maps));
      this.socket.on('connect_error', (err) => observer.error(err));
      this.socket.on('error', (err) => observer.error(err));

      return () => {
        this.socket.off('mapsUpdated');
        this.socket.off('connect_error');
        this.socket.off('error');
      };
    });
  }

  disconnect(): void {
    this.socket.disconnect();
  }

}
