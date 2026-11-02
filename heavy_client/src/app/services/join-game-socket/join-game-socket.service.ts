import { Injectable } from '@angular/core';
import { refusalMessage } from '@app/services/character-form-socket/character-form-socket.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { DropInAccepted } from '@common/interfaces/drop-in-accepted.interface';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Observable, ignoreElements, map, merge, take, tap } from 'rxjs';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';

export type DropInOutcome =
  | ({ type: 'accepted' } & DropInAccepted)
  | { type: 'needsCharacter' }
  | { type: 'refused'; message: string };

@Injectable({
  providedIn: 'root'
})
export class JoinGameSocketService {

  constructor(
    private readonly waitingRoomSocket: WaitingRoomSocketService,
    private readonly socketClientService: SocketClientService
  ) {}

  getUnlockedGames(): Observable<JoinableGame[]> {
    this.waitingRoomSocket.initializeConnection();

    const initial$ = this.socketClientService.onObservable<JoinableGame[]>(
      WaitingRoomEvents.UnlockedGamesList
    );

    const invalidations$ = merge(
      this.socketClientService.onObservable<void>(WaitingRoomEvents.GamesChanged),
      this.socketClientService.onObservable<unknown>(FRIENDS_CHANGED_EVENT),
    ).pipe(
      tap(() => this.socketClientService.send(WaitingRoomEvents.GetUnlockedGames)),
      ignoreElements(),
    );

    this.socketClientService.send(WaitingRoomEvents.GetUnlockedGames);

    return merge(initial$, invalidations$);
  }

  /**
   * Asks to drop into a started game without a character: someone coming back is seated as they
   * were, anyone else has to make a character first.
   */
  requestDropIn(roomId: string): Observable<DropInOutcome> {
    const outcome$ = merge(
      this.socketClientService
        .onObservable<DropInAccepted>(GameEvents.DropInAccepted)
        .pipe(map((accepted): DropInOutcome => ({ type: 'accepted', ...accepted }))),
      this.socketClientService
        .onObservable<unknown>(GameEvents.DropInNeedsCharacter)
        .pipe(map((): DropInOutcome => ({ type: 'needsCharacter' }))),
      this.socketClientService
        .onObservable<SocketError>(WaitingRoomEvents.Error)
        .pipe(map((error): DropInOutcome => ({ type: 'refused', message: refusalMessage(error) }))),
      this.socketClientService
        .onObservable<string>(WaitingRoomEvents.GameInaccessible)
        .pipe(map((message): DropInOutcome => ({ type: 'refused', message }))),
    ).pipe(take(1));

    this.socketClientService.send(GameEvents.DropIn, { roomId });
    return outcome$;
  }

  getGameType(roomId: string | null): Observable<GameType | null> {
    return this.getUnlockedGames().pipe(
      map((games) => {
        const myGame = games.find((game) => game.roomId === roomId);
        return myGame ? myGame.gameMode : null;
      })
    );
  }

}
