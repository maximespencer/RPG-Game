import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Observable, map, merge } from 'rxjs';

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

  getGameType(roomId: string | null): Observable<GameType | null> {
    return this.getUnlockedGames().pipe(
      map((games) => {
        const myGame = games.find((game) => game.roomId === roomId);
        return myGame ? myGame.gameMode : null;
      })
    );
  }

}
