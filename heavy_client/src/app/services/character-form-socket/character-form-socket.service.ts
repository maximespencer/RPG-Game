import { DestroyRef, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { VisibleMapsService } from '@app/services/visible-maps-list/visible-maps-list.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Avatar } from '@common/interfaces/avatar.interface';
import { DropInAccepted } from '@common/interfaces/drop-in-accepted.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { catchError, map, Observable, switchMap, take, tap, throwError } from 'rxjs';

// A create or join the server refused; [message] is a translation key or the server's own text.
export class GameRequestRefusedError extends Error {}

// What to show for a refused create, join or drop-in.
export const refusalMessage = (error: SocketError | undefined): string => {
  switch (error?.code) {
    case SocketErrorCode.BLOCKED_ACCESS_DENIED:
      return 'join.blockedDenied';
    case SocketErrorCode.ENTRY_CANCELLED:
      return 'join.entryCancelled';
    case SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED:
      return 'join.friendsOnlyDenied';
    case SocketErrorCode.INSUFFICIENT_FUNDS:
      return 'join.insufficientFunds';
    default:
      return error?.message ?? '';
  }
};

export interface CharacterFormHandlers {
  onAvatars: (avatars: Avatar[]) => void;
  onGameLocked: (msg: string | null) => void;
  onOrganizerQuit: (msg: string | null) => void;
  onGameUnlocked: () => void;
  onMapDeleted?: (mapId: string) => void;
}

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

  createGame(mapId: string | null, player: Player, access: GameAccess = GameAccess.Public, entryFee = 0): Observable<Game> {
    return this.findMap(mapId).pipe(
      switchMap((fetchedMap) => this.emitCreateGame(fetchedMap, player, access, entryFee)),
      tap((game) => this.saveOrganizerId(game)),
      catchError((err) =>
        throwError(() => (err instanceof GameRequestRefusedError ? err : new Error('Erreur lors de la création du jeu : ' + err))),
      )
    );
  }

  emitJoinGame(roomId: string | null, player: Player): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.JoinGame, { roomId, player });
  }

  joinGame(roomId: string | null, player: Player): Observable<Game> {
    return new Observable<Game>((observer) => {
      if (!roomId) {
        observer.error(new Error('alert.unknownError'));
        return;
      }
      const success = this.socketClientService.onObservable<Game>(WaitingRoomEvents.JoinedGame).pipe(take(1)).subscribe(observer);
      const failure = this.onError().pipe(take(1)).subscribe((error) => observer.error(new GameRequestRefusedError(refusalMessage(error))));
      this.emitJoinGame(roomId, player);
      return () => {
        success.unsubscribe();
        failure.unsubscribe();
      };
    });
  }

  emitDropIn(roomId: string | null, player: Player): void {
    if (!roomId) return;
    this.socketClientService.send(GameEvents.DropIn, { roomId, player });
  }

  onDropInAccepted(): Observable<DropInAccepted> {
    return this.socketClientService.onObservable<DropInAccepted>(GameEvents.DropInAccepted);
  }

  onError(): Observable<SocketError> {
    return this.socketClientService.onObservable<SocketError>(WaitingRoomEvents.Error);
  }

  emitAvatars(roomId: string | null): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.GetAvailableAvatars, roomId);
  }

  // Root-wide service: the listeners live as long as the form ([destroyRef]), not one more set per visit.
  onAllEvents(
    destroyRef: DestroyRef,
    { onAvatars, onGameLocked, onOrganizerQuit, onGameUnlocked, onMapDeleted }: CharacterFormHandlers,
  ): void {
    this.onAvailableAvatarsList().pipe(takeUntilDestroyed(destroyRef)).subscribe(onAvatars);
    this.onGameInaccessible().pipe(takeUntilDestroyed(destroyRef)).subscribe((msg) => onGameLocked(msg));
    this.waitingRoomSocket.onOrganizerQuit().pipe(takeUntilDestroyed(destroyRef)).subscribe((msg) => onOrganizerQuit(msg));
    this.onGameAccessible().pipe(takeUntilDestroyed(destroyRef)).subscribe(() => onGameUnlocked());
    if (onMapDeleted) this.onMapDeleted().pipe(takeUntilDestroyed(destroyRef)).subscribe(onMapDeleted);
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

  // The server answers with the new game, or refuses it (an entry price above the balance, among others).
  private emitCreateGame(selectedMap: Map, player: Player, access: GameAccess, entryFee: number): Observable<Game> {
    return new Observable<Game>((observer) => {
      const success = this.socketClientService.onObservable<Game>(WaitingRoomEvents.NewGameCreated).pipe(take(1)).subscribe(observer);
      const failure = this.onError().pipe(take(1)).subscribe((error) => observer.error(new GameRequestRefusedError(refusalMessage(error))));
      this.socketClientService.send(WaitingRoomEvents.CreateGame, { selectedMap, player, access, entryFee });
      return () => {
        success.unsubscribe();
        failure.unsubscribe();
      };
    });
  }

  private findMap(mapId: string | null): Observable<Map> {
    return this.visibleMapsService.fetchPlayableMaps().pipe(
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
