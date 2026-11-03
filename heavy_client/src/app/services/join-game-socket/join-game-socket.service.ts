import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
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
import { Observable, catchError, filter, ignoreElements, map, merge, of, take, tap, timeout } from 'rxjs';
import { FRIENDS_CHANGED_EVENT } from '@common/constants/friends.const';

export type EntryCheckOutcome = { type: 'allowed' } | { type: 'cancelled' } | { type: 'refused'; message: string };
const ENTRY_CHECK_TIMEOUT_MS = 10_000;
const ENTRY_CONFIRMATION_TIMEOUT_MS = 300_000;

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

  // Subscribe before sending: navigation waits for the server and any explicit block consent.
  checkEntry(roomId: string): Observable<EntryCheckOutcome> {
    return new Observable<EntryCheckOutcome>((observer) => {
      const response = merge(
        this.socketClientService.onObservable<{ roomId: string }>(WaitingRoomEvents.GameEntryChecked).pipe(
          filter((result) => result.roomId === roomId),
          map((): EntryCheckOutcome => ({ type: 'allowed' })),
        ),
        this.socketClientService
          .onObservable<SocketError>(WaitingRoomEvents.Error)
          .pipe(
            map(
              (error): EntryCheckOutcome =>
                error.code === SocketErrorCode.ENTRY_CANCELLED
                  ? { type: 'cancelled' }
                  : { type: 'refused', message: refusalMessage(error) },
            ),
          ),
        this.socketClientService.onObservable<{ data: { roomId: string } }>('blockedUsersWarning').pipe(
          filter((warning) => warning.data?.roomId === roomId),
          map(() => ({ type: 'warning' as const })),
        ),
        this.socketClientService
          .onObservable<void>('disconnect')
          .pipe(map((): EntryCheckOutcome => ({ type: 'refused', message: 'alert.unknownError' }))),
      )
        .pipe(
          timeout({ first: ENTRY_CHECK_TIMEOUT_MS, each: ENTRY_CONFIRMATION_TIMEOUT_MS }),
          filter((result): result is EntryCheckOutcome => result.type !== 'warning'),
          take(1),
          catchError(() => of<EntryCheckOutcome>({ type: 'refused', message: 'alert.unknownError' })),
        )
        .subscribe(observer);
      this.socketClientService.send(WaitingRoomEvents.CheckGameEntry, { roomId });
      return () => response.unsubscribe();
    });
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
