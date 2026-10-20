import { DestroyRef, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { GameEvents } from '@common/enums/socket-events/game-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { BehaviorSubject, Observable, tap } from 'rxjs';

export interface WaitingRoomHandlers {
  onPlayers: (players: Player[]) => void;
  onKicked: (msg: string) => void;
  onOrganizerLeft: (msg: string) => void;
  onGameInit: (game: Game) => void;
  onDropInDropOut?: (enabled: boolean) => void;
}

@Injectable({
  providedIn: 'root'
})
export class WaitingRoomSocketService {
  constructor(
    private readonly socketClientService: SocketClientService,
  ) {}

  private players$ = new BehaviorSubject<Player[]>([]);

  initializeConnection(): void {
    if (!this.socketClientService.isSocketAlive()) {
      this.socketClientService.connect();
    }
  }

  initialize(roomId: string | null, destroyRef: DestroyRef): void {
    this.initializeConnection();
    this.listenForPlayers(roomId, destroyRef);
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

  emitSetDropInDropOut(roomId: string | null, enabled: boolean): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.SetDropInDropOut, { roomId, enabled });
  }

  emitStartGame(roomId: string | null): void {
    if (!roomId) return;
    this.socketClientService.send(WaitingRoomEvents.StartGame, roomId);
  }

  onOrganizerQuit(): Observable<string> {
    return this.socketClientService.onObservable<string>(WaitingRoomEvents.OrganizerLeft);
  }

  // This service lives as long as the app: every listener is tied to [destroyRef], the waiting page's
  // lifetime, or each visit would add another set (old callbacks, a second navigation to /game).
  setupRoom(
    roomId: string | null,
    destroyRef: DestroyRef,
    { onPlayers, onKicked, onOrganizerLeft, onGameInit, onDropInDropOut }: WaitingRoomHandlers,
  ): void {
    // The previous visit's players belong to another room.
    this.players$.next([]);
    // Before initialize: GetPlayers is answered with the option's current state too.
    if (onDropInDropOut) {
      this.socketClientService
        .onObservable<boolean>(WaitingRoomEvents.DropInDropOutUpdated)
        .pipe(takeUntilDestroyed(destroyRef))
        .subscribe(onDropInDropOut);
    }
    this.initialize(roomId, destroyRef);

    this.getPlayers$()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(onPlayers);

    this.onKickedPlayer()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(onKicked);

    this.onOrganizerQuit()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(onOrganizerLeft);

    this.onGameInitialization()
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(({ game }) => onGameInit(game));
  }

  private onGameInitialization(): Observable<{ game: Game }> {
    return this.socketClientService.onObservable<{ game: Game }>(
      GameEvents.GameInitialization
    );
  }

  private listenForPlayers(roomId: string | null, destroyRef: DestroyRef): void {
    if (!roomId) return;
    this.emitGetPlayers(roomId);
    this.onPlayersUpdated()
      .pipe(takeUntilDestroyed(destroyRef))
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
