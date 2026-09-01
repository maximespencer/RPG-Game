import { Injectable } from '@angular/core';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { BehaviorSubject, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
/**
 * Manages player's state during game
 */
export class PlayerStateService {

  currentPlayer: Player;
  nextPlayer: Player | undefined = undefined;

  private readonly playersSubject = new BehaviorSubject<Player[]>([]);
  private readonly teamsSubject = new BehaviorSubject<TeamInfo[]>([]);

  private myPlayerData: Player;

  readonly players$: Observable<Player[]> = this.playersSubject.asObservable();
  readonly teams$: Observable<TeamInfo[]> = this.teamsSubject.asObservable();


  // ======= GETTERS ======= //

  /**
  * Get all players in the game
  */
  get players(): Player[] {
    return this.playersSubject.value;
  }

  /**
   * Get my player
   */
  get myPlayer(): Player {
    return this.myPlayerData;
  }

  /**
   * Check if the current user is the organizer
   */
  get isOrganizer(): boolean {
    return !!this.myPlayerData.isOrganizer;
  }

  /**
   * Gets teams
   */
  get teams(): TeamInfo[] {
    return this.teamsSubject.value;
  }

  // ======= SETTERS =======

  /**
  * Sets players to a Player array
  */
  setPlayers(players: Player[]): void {
    this.playersSubject.next(structuredClone(players));
  }

  /**
   * Sets the current player to a Player
   */
  setCurrentPlayer(player: Player): void {
    this.currentPlayer = structuredClone(player);
  }

  /**
   * Sets the next player to a Player
   */
  setNextPlayer(player: Player | undefined): void {
    this.nextPlayer = player ? structuredClone(player) : undefined;
  }

  /**
   * Sets teams
   */
  setTeams(teams: TeamInfo[]): void {
    this.teamsSubject.next(teams);
  }

  // ======= UPDATERS FOR DATA =======

  /**
   * Initializes myPlayerData with a player object
   */
  initializeMyPlayer(player: Player): void {
    this.myPlayerData = structuredClone(player);
  }

  /**
   * Updates a player in the list
   */

  updatePlayer(updatedPlayer: Player): void {
    const currentPlayers = this.players;

    const updatedPlayers = currentPlayers.map(player =>
      player.playerId === updatedPlayer.playerId
        ? structuredClone(updatedPlayer)
        : player
    );

    this.setPlayers(updatedPlayers);
  }

  /**
   * Updates a player's position in all the data structures it is in :
   * myPlayer
   * currentPlayer
   * PlayerList
   */
  updatePlayerPosition(playerId: string, position: Vec2): void {
    const players = this.players;
    const player = players.find(playerFound => playerFound.playerId === playerId);

    if (player) {
      player.position = { ...position };
      this.setPlayers([...players]);
    }

    if (this.currentPlayer?.playerId === playerId) {
      const updated = {
        ...this.currentPlayer,
        position: { ...position }
      };
      this.setCurrentPlayer(updated);
    }

    if (this.myPlayer.playerId === playerId) {
      this.myPlayer.position = { ...position };
    }
  }

  /**
   * Updates players after a combat
   */
  updatePlayersAfterCombat(updatedPlayers: Player[]): void {
    this.setPlayers(updatedPlayers);

    const currentPlayerId = this.currentPlayer?.playerId ?? '';
    const updatedCurrent = this.findPlayerInList(currentPlayerId, updatedPlayers);
    if (updatedCurrent) {
      this.setCurrentPlayer(updatedCurrent);
    }

    const myPlayerId = this.myPlayer.playerId;
    const updatedMyPlayer = this.findPlayerInList(myPlayerId, updatedPlayers);

    if (updatedMyPlayer && this.myPlayer) {
      this.myPlayerData.position = structuredClone(updatedMyPlayer.position);
      this.myPlayerData.nLifePoints = updatedMyPlayer.nLifePoints;
      this.myPlayerData.nWins = updatedMyPlayer.nWins;
    }
  }

  /**
   * Finds a player in a player list from its id
   */
  findPlayerInList(playerId: string, playerList: Player[]): Player | undefined {
    return playerList.find(player => player.playerId === playerId);
  }

  splitPlayersInTeams(): void {
    const teamA = this.teams[0];
    const teamB = this.teams[1];

    teamA.members = this.players.filter(player => teamA.members.some(member => member.playerId === player.playerId));
    teamB.members = this.players.filter(player => teamB.members.some(member => member.playerId === player.playerId));

    const newTeams = [teamA, teamB];
    this.setTeams(newTeams);
  }

  updatePlayerAfterSanctuary(updatedPlayer: Player): void {
    this.updatePlayer(updatedPlayer);

    if (this.myPlayer.playerId === updatedPlayer.playerId) {
      this.myPlayerData = structuredClone(updatedPlayer);
    }

    if (this.currentPlayer?.playerId === updatedPlayer.playerId) {
      this.currentPlayer = structuredClone(updatedPlayer);
    }
  }
}
