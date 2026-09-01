import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute, Router } from '@angular/router';
import { AlertModalComponent } from '@app/components/alert-modal/alert-modal.component';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { PageHeaderComponent } from '@app/components/page-header/page-header.component';
import { PlayerCardComponent } from '@app/components/player-card/player-card.component';
import { VirtualPlayerFormComponent } from '@app/components/virtual-player-form/virtual-player-form.component';
import { AlertType } from '@app/enums/alert/alert-type.enum';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Subject, takeUntil } from 'rxjs';

@Component({
  selector: 'app-wait-page',
  imports: [PageHeaderComponent, PlayerCardComponent, ChatBoxComponent, MatIconModule, AlertModalComponent, CommonModule, VirtualPlayerFormComponent],
  templateUrl: './wait-page.component.html',
  styleUrls: ['./wait-page.component.scss']
})
export class WaitPageComponent implements OnInit, OnDestroy {

  players: Player[] = [];
  protected organizerSocketId: string | null = null;
  protected isCurrentOrganizer = false;
  protected kickingMessage: string | null = null;
  protected alertType = AlertType;
  protected myPlayerName: string = 'ANONYMOUS';

  protected isVirtualFormOpen = false;

  private roomId: string | null = null;
  private nMaxPlayers: number = 0;
  private currentGameMode: GameType | null = null;
  private destroy$ = new Subject<void>();

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly waitingRoomService: WaitingRoomSocketService,
    private readonly joinGameSocketService: JoinGameSocketService,
    private readonly gameCoordinator: GameCoordinatorService,
  ) {}

  ngOnInit(): void {
    this.roomId = this.route.snapshot.paramMap.get(SessionStorageKeys.RoomId);
    this.nMaxPlayers = Number(this.route.snapshot.paramMap.get('maxPlayers'));
    this.organizerSocketId = sessionStorage.getItem(SessionStorageKeys.OrganiserSocketId);
    this.initializeSockets();
    this.joinGameSocketService
      .getGameType(this.roomId)
      .pipe(takeUntil(this.destroy$))
      .subscribe((mode) => {
        this.currentGameMode = mode;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }


  @HostListener('window:beforeunload')
  handleDeconnexion() {
    this.quit();
  }

  @HostListener('window:popstate')
  handleBrowserBack() {
    this.quit();
  }

  removePlayer(targetPlayerId: string): void {
    this.waitingRoomService.emitKickPlayer(this.roomId, targetPlayerId);
  }

  quit(): void {
    sessionStorage.removeItem(SessionStorageKeys.OrganiserSocketId);
    sessionStorage.removeItem(SessionStorageKeys.PlayerName);
    this.waitingRoomService.emitPlayerQuit(this.roomId);
  }

  startGame(): void {
    this.waitingRoomService.emitStartGame(this.roomId);
  }

  returnToHome(): void {
    this.kickingMessage = null;
    this.router.navigate(['/']);
  }

  initializeSockets(): void {
    if (!this.roomId) return;
    this.waitingRoomService.setupRoom(
      this.roomId,
      this.handlePlayersUpdate.bind(this),
      this.handleMessage.bind(this),
      this.handleMessage.bind(this),
      this.handleGameInit.bind(this)
    );
  }

  protected get nEmptySlots(): number[] {
    const emptyCount = this.nMaxPlayers - this.players.length;
    return Array(Math.max(0, emptyCount)).fill(0);
  }

  protected disableStartButton(): boolean {
    if (this.players.length < 2) {
      return true;
    }
    if (this.currentGameMode === GameType.Ctf && this.players.length % 2 !== 0) {
      return true;
    }
    return false;
  }

  private handlePlayersUpdate(players: Player[]): void {
    this.players = players;
    const playerName = sessionStorage.getItem(SessionStorageKeys.PlayerName);
    this.myPlayerName = playerName ? playerName : 'ANONYMOUS';
    this.isCurrentOrganizer = !!players[0] && players[0].character.characterName === playerName;
  }

  private handleMessage(msg: string): void {
    this.kickingMessage = msg;
  }

  private handleGameInit(game: Game): void {
    this.gameCoordinator.initGame(game);
    this.router.navigate(['/game', game.roomId, game.mapId]);
  }

  protected isMyPlayer(player: Player): boolean {
    return player.playerId === this.gameCoordinator.myPlayer.playerId;
  }

  protected getGameRoomId(): string | null {
    return this.roomId;
  }

  protected handleAddVirtualPlayer(profile: ProfileType) {
    if (!this.roomId) return;
    this.waitingRoomService.emitAddBot(this.roomId, { profile });
    this.closeVirtualPlayerForm();
  }

  protected openVirtualPlayerForm() {
    this.isVirtualFormOpen = true;
  }

  protected closeVirtualPlayerForm() {
    this.isVirtualFormOpen = false;
  }
}
