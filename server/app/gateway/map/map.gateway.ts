import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { OnEvent } from '@nestjs/event-emitter';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: true })
export class MapGateway {
  @WebSocketServer()
  server: Server;

  // No payload on purpose: each client refetches its own filtered list over authenticated HTTP,
  // so a private map never travels over a broadcast.
  @OnEvent(MapEvents.Created)
  @OnEvent(MapEvents.Edited)
  @OnEvent(MapEvents.StateChanged)
  @OnEvent(MapEvents.Deleted)
  @OnEvent(MapEvents.OwnerMapsDeleted)
  handleMapsChanged(): void {
    this.server.emit(MapEvents.Changed);
  }

  @OnEvent(MapEvents.Deleted)
  handleMapDeleted(mapId: string): void {
    this.server.emit('mapDeleted', mapId);
  }

  @OnEvent(MapEvents.OwnerMapsDeleted)
  handleOwnerMapsDeleted(mapIds: string[]): void {
    for (const mapId of mapIds) this.server.emit('mapDeleted', mapId);
  }
}
