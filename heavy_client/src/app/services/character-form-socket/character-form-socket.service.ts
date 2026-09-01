import { Injectable } from '@angular/core';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { catchError, map, Observable, switchMap, take, tap, throwError } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class CharacterFormSocketService {

  constructor(
    private readonly visibleMapsService: VisibleMapsService,
    private readonly socketClientService: SocketClientService,
    private readonly waitingRoomSocket: WaitingRoomSocketService,
  ) {}

  initialize(roomId: string | null): void {
    this.waitingRoomSocket.initializeConnection();
    if (roomId) this.emitJoinRoom(roomId);
  }

  createGame(mapId: string | null, player: Player): Observable<Game> {
    return this.findMap(mapId).pipe(
      switchMap((fetchedMap) => this.emitCreateGame(fetchedMap, player)),
      tap((game) => this.saveOrganizerId(game)),
      catchError((err) => throwError(() => new Error('Erreur lors de la création du jeu : ' + err)))
    );
  }

  emitJoinGame(roomId: string | null, player: Player): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.JoinGame, { roomId, player });
  }

  emitAvatars(roomId: string | null): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.GetAvailableAvatars, roomId);
  }

  onAllEvents(
    onAvatars: (avatars: Avatar[]) => void,
    onGameLocked: (msg: string | null) => void,
    onOrganizerQuit: (msg: string | null) => void,
    onGameUnlocked: () => void,
    onMapDeleted?: (mapId: string) => void
  ): void {
    this.onAvailableAvatarsList().subscribe(onAvatars);

    this.onGameInaccessible().subscribe((msg) => onGameLocked(msg));
    this.waitingRoomSocket.onOrganizerQuit().subscribe((msg) => {
      onOrganizerQuit(msg);
    });

    this.onGameAccessible().subscribe(() => onGameUnlocked());

    if (onMapDeleted) {
      this.onMapDeleted().subscribe(onMapDeleted);
    }
  }

  onAvailableAvatarsList(): Observable<Avatar[]> {
    return this.socketClientService.onObservable<Avatar[]>(WaitingRoomEvents.AvailableAvatarsList);
  }

  onGameInaccessible(): Observable<string> {
     return this.socketClientService
      .onObservable<string | { message?: string }>(WaitingRoomEvents.GameInaccessible)
      .pipe(map(receivedMessage => typeof receivedMessage === 'string' ? receivedMessage : receivedMessage?.message ?? ''));
  }

  onMapDeleted(): Observable<string> {
    return this.socketClientService.onObservable<string>('mapDeleted');
  }

  onGameAccessible(): Observable<string> {
    return this.socketClientService.onObservable<string>(WaitingRoomEvents.GameAccessible);
  }


  private emitJoinRoom(roomId: string | null): void {
    this.socketClientService.send(WaitingRoomEvents.JoinRoom, roomId);
  }

  private emitCreateGame(selectedMap: Map, player: Player): Observable<Game> {
    this.socketClientService.send(WaitingRoomEvents.CreateGame, { selectedMap, player });
    return this.socketClientService
      .onObservable<Game>(WaitingRoomEvents.NewGameCreated)
      .pipe(take(1));
  }

  private findMap(mapId: string | null): Observable<Map> {
    return this.visibleMapsService.fetchVisibleMaps().pipe(
      map((maps) => {
        const foundMap = maps.find((mapfounded) => mapfounded._id === mapId);
        if (!foundMap) throw new Error('Map introuvable');
        return foundMap;
      })
    );
  }

  private saveOrganizerId(game: Game): void {
    const organizerId = game.players[0]?.socketId ?? '';
    sessionStorage.setItem(SessionStorageKeys.OrganiserSocketId, organizerId);
  }

}
