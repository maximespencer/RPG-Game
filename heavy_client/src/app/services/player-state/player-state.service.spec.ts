import { TestBed } from '@angular/core/testing';

import { Team } from '@common/enums/team.enum';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { mockPlayers } from '@common/mocks/player-mocks';
import { PlayerStateService } from './player-state.service';

describe('PlayerStateService', () => {
  let service: PlayerStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PlayerStateService);
    service['myPlayerData'] = mockPlayers[0];
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('setters and getters', () => {
    it('should initialize myPlayer', () => {
      const mockPlayer = { ...mockPlayers[1], isOrganizer: true };
      service.initializeMyPlayer(mockPlayer);

      expect(service.myPlayer).toEqual(mockPlayer);
      expect(service.isOrganizer).toBeTrue();
    });

    it('should set players', () => {
      const players = [mockPlayers[0], mockPlayers[1]];
      service.setPlayers(players);
      expect(service.players.length).toBe(players.length);
    });

    it('should set current player', () => {
      service.setCurrentPlayer(mockPlayers[0]);
      expect(service.currentPlayer).toEqual(mockPlayers[0]);
    });

    it('should set next player', () => {
      service.setNextPlayer(mockPlayers[2]);
      expect(service.nextPlayer).toEqual(mockPlayers[2]);
    });

    it('should set next player to undefined if player undefined', () => {
      service.setNextPlayer(undefined);
      expect(service.nextPlayer).toBeUndefined();
    });

    it('should set teams', () => {
      const mockTeams: TeamInfo[] = [
        { name: Team.TeamA, members: [mockPlayers[0]] },
        { name: Team.TeamB, members: [mockPlayers[1]] },
      ];
      service.setTeams(mockTeams);
      expect(service.teams).toEqual(mockTeams);
      expect(service.teams.length).toBe(mockTeams.length);
    });

    it('should return false for isOrganizer when myPlayer is not organizer', () => {
      const mockPlayer = { ...mockPlayers[0], isOrganizer: false };
      service.initializeMyPlayer(mockPlayer);
      expect(service.isOrganizer).toBeFalse();
    });
  });

  describe('updatePlayer', () => {
    it('should update a player', () => {
      const players = [mockPlayers[0], mockPlayers[1]];
      service.setPlayers(players);

      const newValuePlayer = { ...mockPlayers[1], nLifePoints: 0 };
      service.updatePlayer(newValuePlayer);

      const updatedPlayer = service.players.find(player => player.playerId === newValuePlayer.playerId);
      expect(updatedPlayer?.nLifePoints).toBe(0);
    });
  });

  describe('updatePlayerPosition', () => {
    it('should update player position in players list', () => {
      const players = [mockPlayers[0], mockPlayers[1]];
      service.setPlayers(players);
      const newPosition: Vec2 = { x: 10, y: 20 };

      service.updatePlayerPosition(mockPlayers[0].playerId, newPosition);

      const updatedPlayer = service.players.find(p => p.playerId === mockPlayers[0].playerId);
      expect(updatedPlayer?.position).toEqual(newPosition);
    });

    it('should update currentPlayer position if it matches playerId', () => {
      const player = { ...mockPlayers[0], position: { x: 0, y: 0 } };
      service.setCurrentPlayer(player);
      const newPosition: Vec2 = { x: 5, y: 15 };

      service.updatePlayerPosition(player.playerId, newPosition);

      expect(service.currentPlayer?.position).toEqual(newPosition);
    });

    it('should update myPlayer position if it matches playerId', () => {
      const player = { ...mockPlayers[0], position: { x: 0, y: 0 } };
      service.initializeMyPlayer(player);
      const newPosition: Vec2 = { x: 8, y: 12 };

      service.updatePlayerPosition(player.playerId, newPosition);

      expect(service.myPlayer.position).toEqual(newPosition);
    });

    it('should not update position if player is not found', () => {
      mockPlayers[0].position = undefined;
      const players = [{ ...mockPlayers[0] }];
      service.setPlayers(players);

      service.updatePlayerPosition('id', { x: 99, y: 99 });

      expect(service.players[0].position).toBe(undefined);
    });

    it('should not update currentPlayer if playerId does not match', () => {
      mockPlayers[0].position = { x: 1, y: 0 };
      service.setCurrentPlayer(mockPlayers[0]);
      const originalPosition = { ...mockPlayers[0].position };

      service.updatePlayerPosition('id', { x: 99, y: 99 });

      expect(service.currentPlayer?.position).toEqual(originalPosition as Vec2);
    });
  });

  describe('updatePlayersAfterCombat', () => {
    it('should update all players after combat', () => {
      const originalPlayers = [mockPlayers[0], mockPlayers[1]];
      service.setPlayers(originalPlayers);

      const updatedPlayers = [
        { ...mockPlayers[0], nLifePoints: 50, nWins: 1 },
        { ...mockPlayers[1], nLifePoints: 30, nWins: 0 }
      ];

      service.updatePlayersAfterCombat(updatedPlayers);

      expect(service.players.length).toBe(2);
      expect(service.players[0].nLifePoints).toBe(updatedPlayers[0].nLifePoints);
      expect(service.players[1].nLifePoints).toBe(updatedPlayers[1].nLifePoints);
    });

    it('should update currentPlayer after combat', () => {
      service.setCurrentPlayer(mockPlayers[0]);
      const updatedPlayers = [
        { ...mockPlayers[0], nLifePoints: 25, position: { x: 5, y: 5 } }
      ];

      service.updatePlayersAfterCombat(updatedPlayers);

      expect(service.currentPlayer?.nLifePoints).toBe(updatedPlayers[0].nLifePoints);
      expect(service.currentPlayer?.position).toEqual(updatedPlayers[0].position);
    });

    it('should update myPlayer after combat', () => {
      const myPlayer = { ...mockPlayers[0], nLifePoints: 100, nWins: 0 };
      service.initializeMyPlayer(myPlayer);

      const updatedPlayers = [
        { ...mockPlayers[0], nLifePoints: 75, nWins: 2, position: { x: 10, y: 10 } }
      ];

      service.updatePlayersAfterCombat(updatedPlayers);

      expect(service.myPlayer.nLifePoints).toBe(updatedPlayers[0].nLifePoints);
      expect(service.myPlayer.nWins).toBe(updatedPlayers[0].nWins);
      expect(service.myPlayer.position).toEqual(updatedPlayers[0].position);
    });

    it('should not update currentPlayer if not found in updated players', () => {
      service.setCurrentPlayer(mockPlayers[0]);
      const originalCurrent = service.currentPlayer;
      const updatedPlayers = [mockPlayers[1]];

      service.updatePlayersAfterCombat(updatedPlayers);

      expect(service.currentPlayer).toEqual(originalCurrent);
    });

    it('should not update myPlayer if not found in updated players', () => {
      const myPlayer = { ...mockPlayers[0], nLifePoints: 100 };
      service.initializeMyPlayer(myPlayer);
      const originalLife = service.myPlayer.nLifePoints;

      const updatedPlayers = [mockPlayers[1]];
      service.updatePlayersAfterCombat(updatedPlayers);

      expect(service.myPlayer.nLifePoints).toBe(originalLife);
    });
  });

  describe('findPlayerInList', () => {
    it('should find player by id', () => {
      const players = [mockPlayers[0], mockPlayers[1], mockPlayers[2]];
      const found = service.findPlayerInList(mockPlayers[1].playerId, players);

      expect(found).toEqual(mockPlayers[1]);
    });

    it('should return undefined if player not found', () => {
      const players = [mockPlayers[0], mockPlayers[1]];
      const found = service.findPlayerInList('non-existent-id', players);

      expect(found).toBeUndefined();
    });

    it('should return undefined if empty player list', () => {
      const found = service.findPlayerInList(mockPlayers[0].playerId, []);

      expect(found).toBeUndefined();
    });
  });


  describe('splitPlayersInTeams', () => {
    it('should split players from players list into teams', () => {
      service.setPlayers([mockPlayers[0], mockPlayers[1]]);

      const mockTeams: TeamInfo[] = [
        { name: Team.TeamA, members: [mockPlayers[0]] } as TeamInfo,
        { name: Team.TeamB, members: [mockPlayers[1]] } as TeamInfo
      ];

      service.setTeams(mockTeams);

      service.splitPlayersInTeams();

      const teams = service.teams;
      expect(teams[0].members[0]).toEqual(mockPlayers[0]);
      expect(teams[1].members[0]).toEqual(mockPlayers[1]);
    });
  });

  describe('updatePlayerAfterSanctuary', () => {
    it('should update the player in players list', () => {
      const players = [mockPlayers[0], mockPlayers[1]];
      service.setPlayers(players);

      const updatedLife = 88;
      const updated = { ...mockPlayers[1], nLifePoints: updatedLife };

      service.updatePlayerAfterSanctuary(updated);

      const stored = service.players.find(p => p.playerId === updated.playerId);
      expect(stored?.nLifePoints).toBe(updatedLife);
    });

    it('should update myPlayerData when updated player is myPlayer', () => {
      const myPlayerLife = 40;
      const updatedLife = 99;

      const my = { ...mockPlayers[0], nLifePoints: myPlayerLife };
      service.initializeMyPlayer(my);

      const updated = { ...mockPlayers[0], nLifePoints: updatedLife };

      service.updatePlayerAfterSanctuary(updated);

      expect(service['myPlayerData'].nLifePoints).toBe(updatedLife);
    });

    it('should not update myPlayerData if ids do not match', () => {
      const initialLife = 40;
      const otherLife = 99;

      const my = { ...mockPlayers[0], nLifePoints: initialLife };
      service.initializeMyPlayer(my);

      const updated = { ...mockPlayers[1], nLifePoints: otherLife };

      service.updatePlayerAfterSanctuary(updated);

      expect(service['myPlayerData'].nLifePoints).toBe(initialLife);
    });

    it('should update currentPlayer when ids match', () => {
      const initialLife = 20;
      const updatedLife = 77;

      const current = { ...mockPlayers[1], nLifePoints: initialLife };
      service.setCurrentPlayer(current);

      const updated = { ...mockPlayers[1], nLifePoints: updatedLife };

      service.updatePlayerAfterSanctuary(updated);

      expect(service.currentPlayer?.nLifePoints).toBe(updatedLife);
    });

    it('should not update currentPlayer when ids do not match', () => {
      const originalLife = 20;
      const updatedLife = 99;

      const current = { ...mockPlayers[1], nLifePoints: originalLife };
      service.setCurrentPlayer(current);

      const updated = { ...mockPlayers[0], nLifePoints: updatedLife };

      service.updatePlayerAfterSanctuary(updated);

      expect(service.currentPlayer?.nLifePoints).toBe(originalLife);
    });
  });

});
