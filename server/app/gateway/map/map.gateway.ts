import { MapService } from '@app/services/map/map.service';
import { MapEvents } from '@common/enums/socket-events/map-events.enum';
import { OnEvent } from '@nestjs/event-emitter';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: true })
export class MapGateway {
  @WebSocketServer()
  server: Server;

  constructor(private readonly mapService: MapService) {}

  @OnEvent(MapEvents.Deleted)
  @OnEvent(MapEvents.ToggledVisibility)
  @OnEvent(MapEvents.Edited)
  async handleUpdate() {
    const maps = await this.mapService.getAllMaps();
    this.server.emit(MapEvents.MapsUpdated, maps);
  }

  @OnEvent(MapEvents.Deleted)
  handleMapDeleted(mapId: string) {
    this.server.emit('mapDeleted', mapId); 
  }


}
