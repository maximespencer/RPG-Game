import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SocketClientService {
  socket!: Socket;

  isSocketAlive(): boolean {
    return this.socket && this.socket.connected;
  }

  connect(): void {
    this.socket = io(environment.serverUrl, { transports: ['websocket', 'polling'], upgrade: false });
  }

  disconnect(): void {
    this.socket.disconnect();
  }

  on<T>(event: string, action: (data: T) => void): void {
    this.ensureSocketConnected();
    this.socket.on(event, action);
  }

  onObservable<T>(event: string): Observable<T> {
    this.ensureSocketConnected();
    return new Observable<T>((observer) => {
      this.socket.on(event, (data: T) => {
        observer.next(data);
      });

      return () => {
        this.socket.off(event);
      };
    });
  }

  send<T>(event: string, data?: T, callback?: () => void): void {
    this.ensureSocketConnected();
    this.socket.emit(event, ...[data, callback].filter((x) => x));
  }

  private ensureSocketConnected(): void {
    if (!this.isSocketAlive()) {
      this.connect();
    }
  }
}
