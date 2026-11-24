import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SocketClientService {
  socket!: Socket;

  constructor(private readonly zone: NgZone) {}

  isSocketAlive(): boolean {
    // `active` (not `connected`) is what we want here: it becomes true synchronously
    // as soon as a socket is created (well before its handshake completes) and only
    // goes false after an explicit disconnect(). Using `connected` instead left a gap
    // during which every in-flight caller thought no socket existed yet and opened
    // its own new connection, leaving several orphaned sockets and dropped listeners.
    return !!this.socket?.active;
  }

  connect(): void {
    this.socket = io(environment.serverUrl, { transports: ['websocket', 'polling'], upgrade: false });
  }

  disconnect(): void {
    this.socket?.disconnect();
  }

  on<T>(event: string, action: (data: T) => void): void {
    this.ensureSocketConnected();
    this.socket.on(event, action);
  }

  onObservable<T>(event: string): Observable<T> {
    this.ensureSocketConnected();
    return new Observable<T>((observer) => {
      const socket = this.socket;
      const handler = (data: T) => {
        // Socket.IO dispatches its own callbacks. Its transport may have been opened outside
        // Angular during session restoration; UI updates must still trigger change detection.
        this.zone.run(() => observer.next(data));
      };
      socket.on(event, handler);

      return () => {
        socket.off(event, handler);
      };
    });
  }

  send<T>(event: string, data?: T, callback?: () => void): void {
    this.ensureSocketConnected();
    this.socket.emit(event, ...[data, callback].filter((x) => x));
  }

  // Rejects when no acknowledgement arrives in time, including when the server is unreachable: the
  // emit is buffered until a connection that never comes.
  emitWithAck<R>(event: string, data: unknown, timeoutMs: number): Promise<R> {
    this.ensureSocketConnected();
    return this.socket.timeout(timeoutMs).emitWithAck(event, data);
  }

  private ensureSocketConnected(): void {
    if (!this.isSocketAlive()) {
      this.connect();
    }
  }
}
