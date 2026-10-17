import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { SocketError } from '@common/interfaces/socket-error.interface';
import { Observable, map, merge, take } from 'rxjs';

export type DropInOutcome =
  | { type: 'accepted'; game: Game; player: Player }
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

  getUnlockedGames(): Observable<Game[]> {
    this.waitingRoomSocket.initializeConnection();

    const initial$ = this.socketClientService.onObservable<Game[]>(
      WaitingRoomEvents.UnlockedGamesList
    );

    const updates$ = this.socketClientService.onObservable<Game[]>(
      WaitingRoomEvents.UnlockedGamesUpdated
    );

    this.socketClientService.send(WaitingRoomEvents.GetUnlockedGames);

    return merge(initial$, updates$);
  }

  /**
   * Asks to drop into a started game without a character: someone coming back is seated as they
   * were, anyone else has to make a character first.
   */
  requestDropIn(roomId: string): Observable<DropInOutcome> {
    const outcome$ = merge(
      this.socketClientService
        .onObservable<{ game: Game; player: Player }>(GameEvents.DropInAccepted)
        .pipe(map(({ game, player }): DropInOutcome => ({ type: 'accepted', game, player }))),
      this.socketClientService
        .onObservable<unknown>(GameEvents.DropInNeedsCharacter)
        .pipe(map((): DropInOutcome => ({ type: 'needsCharacter' }))),
      this.socketClientService
        .onObservable<SocketError>(WaitingRoomEvents.Error)
        .pipe(map((error): DropInOutcome => ({ type: 'refused', message: error?.message ?? '' }))),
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
