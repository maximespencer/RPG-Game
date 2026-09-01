import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { BehaviorSubject, Observable, tap } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class WaitingRoomSocketService {
  constructor(
    private readonly socketClientService: SocketClientService,
  ) {}

  private readonly destroyRef = inject(DestroyRef);
  private players$ = new BehaviorSubject<Player[]>([]);

  initializeConnection(): void {
    if (!this.socketClientService.isSocketAlive()) {
      this.socketClientService.connect();
    }
  }

  initialize(roomId: string | null): void {
    this.initializeConnection();
    this.listenForPlayers(roomId);
  }

  emitGetPlayers(roomId: string): void {
    this.socketClientService.send(WaitingRoomEvents.GetPlayers, roomId);
  }

  emitKickPlayer(roomId: string | null, targetPlayerId: string | null): void {
    if (!roomId || !targetPlayerId) return;
    this.socketClientService.send(WaitingRoomEvents.KickPlayer, {
      roomId,
      targetPlayerId,
    });
  }

  emitPlayerQuit(roomId: string | null): void {
    this.socketClientService.send(WaitingRoomEvents.PlayerQuit, {
      roomId,
    });
  }

  emitAddBot(roomId: string, virtualPlayer: Partial<VirtualPlayer>) {
    if (!roomId || !virtualPlayer?.profile) return;

    this.socketClientService.send(WaitingRoomEvents.JoinBot, {
      roomId,
      profile: virtualPlayer.profile
    });
  }

  emitStartGame(roomId: string | null): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.StartGame, roomId);
  }

  onOrganizerQuit(): Observable<string> {
    return this.socketClientService.onObservable<string>(WaitingRoomEvents.OrganizerLeft);
  }

  setupRoom(
    roomId: string | null,
    onPlayers: (players: Player[]) => void,
    onKicked: (msg: string) => void,
    onOrganizerLeft: (msg: string) => void,
    onGameInit: (game: Game) => void,
  ): void {
    this.initialize(roomId);

    this.getPlayers$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(onPlayers);

    this.onKickedPlayer()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(onKicked);

    this.onOrganizerQuit()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(onOrganizerLeft);

    this.onGameInitialization()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ game }) => onGameInit(game));
  }

  private onGameInitialization(): Observable<{ game: Game }> {
    return this.socketClientService.onObservable<{ game: Game }>(
      GameEvents.GameInitialization
    );
  }

  private listenForPlayers(roomId: string | null): void {
    if (!roomId) return;
    this.emitGetPlayers(roomId);
    this.onPlayersUpdated()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(players => this.handlePlayersUpdate(players));
  }

  private handlePlayersUpdate(players: Player[]): void {
    this.syncPlayerName(players);
    this.players$.next(players);
  }

  private syncPlayerName(players: Player[]): void {
    const storedName = sessionStorage.getItem(SessionStorageKeys.PlayerName);
    if (!storedName) return;

    const mySocketId = this.socketClientService.socket?.id;
    const myPlayer = players.find((p) => p.socketId === mySocketId);

    if (myPlayer?.character.characterName && myPlayer.character.characterName !== storedName) {
      sessionStorage.setItem(SessionStorageKeys.PlayerName, myPlayer.character.characterName);
    }
  }

  private getPlayers$(): Observable<Player[]> {
    return this.players$.asObservable();
  }

  private onPlayersUpdated(): Observable<Player[]> {
    return this.socketClientService.onObservable<Player[]>(WaitingRoomEvents.PlayersUpdated);
  }

  private onKickedPlayer(): Observable<string> {
    return this.socketClientService
    .onObservable<string>(WaitingRoomEvents.KickedPlayer)
    .pipe(
      tap(() => {
        sessionStorage.removeItem(SessionStorageKeys.PlayerName);
        sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
      })
    );
  }
}
