import { Injectable } from '@angular/core';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { CombatEvents } from '@common/enums/socket-events/combat-events.enum';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Observable } from 'rxjs';


@Injectable({
  providedIn: 'root'
})
export class GameSocketService {
  constructor(public socketClientService: SocketClientService) {}

  emitAbandonGame(roomId: string): void {
    this.socketClientService.send(GameEvents.AbandonGame, { roomId });
  }

  onAbandonGame(): Observable<string> {
    return this.socketClientService.onObservable<string>(GameEvents.AbandonGame);
  }

  onGameTerminated(): Observable<string> {
    return this.socketClientService.onObservable<string>(GameEvents.GameTerminated);
  }

  onGameOver(): Observable<{ winner: string; roomId: string }> {
    return this.socketClientService.onObservable<{ winner: string; roomId: string }>(
      CombatEvents.GameOver
    );
  }

  // Sent when a player drops into a CTF game, with the team they were put in.
  onTeamsUpdated(): Observable<TeamInfo[]> {
    return this.socketClientService.onObservable<TeamInfo[]>(GameEvents.TeamsUpdated);
  }

  onPlayersUpdated(): Observable<Player[]> {
    return this.socketClientService.onObservable<Player[]>(WaitingRoomEvents.PlayersUpdated);
  }


  onBoardUpdated(): Observable<GameBoard> {
    return this.socketClientService.onObservable<GameBoard>(GameEvents.BoardUpdated);
  }


  onDebugMode(): Observable<{ newState: boolean }> {
    return this.socketClientService.onObservable<{ newState: boolean }>(
      GameEvents.DebugMode
    );
  }

  onGameOverCTF() {
    return this.socketClientService.onObservable<Player>(GameEvents.GameOverCTF);
  }

  emitDebugMode(roomId: string, newState: boolean): void {
    this.socketClientService.send(
      GameEvents.DebugMode, { roomId, newState });
  }

  connect(): Promise<void> {
    return new Promise((resolve) => {
      if (this.socketClientService.isSocketAlive()) {
        resolve();
      } else {
        this.socketClientService.connect();
      }
    });
  }

  disconnect() {
    this.socketClientService.disconnect();
  }

}
