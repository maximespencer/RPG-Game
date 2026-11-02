/* eslint-disable max-lines */
import { makeGameBoard } from '@app/test-utils/make-board.function.test-utils';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { GameAccess } from '@common/enums/game-access.enum';
import { MaxPlayers } from '@common/enums/max-players.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { RoomsService } from './rooms.service';

describe('RoomsService', () => {
  let service: RoomsService;

  const mockBoard: GameBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RoomsService],
    }).compile();

    service = module.get<RoomsService>(RoomsService);

    service['games'] = [
      {
        roomId: '3728',
        organizerUserId: 'user-1',
        access: GameAccess.Public,
        players: [],
        currPlayer: {} as Player,
        mapId: '9607',
        maxPlayers: MaxPlayers.SmallMax,
        isLocked: true,
        availableAvatars: Object.values(AvatarEnum).map((avatar) => ({
          avatar,
          isTaken: false,
        })),
        board: mockBoard,
        boardSize: BoardSize.Small,
        isDebug: false,
        gameMode: GameType.Classic,
      },
    ];
    jest.spyOn(service, 'boardToGameBoard').mockReturnValue({ tiles: [] });

  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should find game by roomId', () => {
    const mockMap = { _id: 'map5', size: BoardSize.Medium } as Map;
    const mockPlayer = { socketId: 'p1', character: { characterName: 'Hero' } } as Player;

    const created = service.createGame(mockMap, mockPlayer);
    const found = service.findGameByRoomId(created.roomId);

    expect(found).toBe(created);
  });

  it('should find the waiting game a socket is in, skipping started games', () => {
    service['games'][0].players = [{ socketId: 'p1' } as Player];
    expect(service.findWaitingGameBySocketId('p1')).toBeUndefined();

    const created = service.createGame({ _id: 'map5', size: BoardSize.Medium } as Map, { socketId: 'p1' } as Player);
    expect(service.findWaitingGameBySocketId('p1')).toBe(created);
    expect(service.findWaitingGameBySocketId('unknown')).toBeUndefined();
  });

  it('should return undefined if no game matches roomId', () => {
    expect(service.findGameByRoomId('unknown')).toBeUndefined();
  });

  it('should create a game with proper structure', () => {
    const mockMap = { _id: 'map1', size: BoardSize.Small, board: [[]] } as unknown as Map;
    const mockPlayer = { socketId: 'p1', character: { characterName: 'Test' } } as Player;

    const result = service.createGame(mockMap, mockPlayer);

    expect(result.roomId).toBeDefined();
    expect(result.players).toHaveLength(1);
    expect(result.availableAvatars.every(a => a.isTaken === false)).toBe(true);
  });

  it('should keep the map preview of a new game until the game is deleted (3.5.1.3)', () => {
    const mockMap = { _id: 'map1', size: BoardSize.Small, board: [[]], image: 'data:image/jpeg;base64,AAAA' } as unknown as Map;
    const mockPlayer = { socketId: 'p1', character: { characterName: 'Test' } } as Player;

    const { roomId } = service.createGame(mockMap, mockPlayer);

    expect(service.mapImageOf(roomId)).toBe('data:image/jpeg;base64,AAAA');
    service.deleteGame(roomId);
    expect(service.mapImageOf(roomId)).toBeNull();
  });

  it('should announce every deleted game, so the game lists drop it', () => {
    const deleted: string[] = [];
    const subscription = service.deletedRooms.subscribe((deletedId) => deleted.push(deletedId));
    const mockMap = { _id: 'map1', size: BoardSize.Small, board: [[]] } as unknown as Map;
    const { roomId } = service.createGame(mockMap, { socketId: 'p1', character: { characterName: 'Test' } } as Player);

    service.deleteGame(roomId);

    expect(deleted).toEqual([roomId]);
    subscription.unsubscribe();
  });

  it('should have no map preview for a map without an image', () => {
    const mockMap = { _id: 'map1', size: BoardSize.Small, board: [[]] } as unknown as Map;
    const mockPlayer = { socketId: 'p1', character: { characterName: 'Test' } } as Player;

    const { roomId } = service.createGame(mockMap, mockPlayer);

    expect(service.mapImageOf(roomId)).toBeNull();
  });

  it('should add player and rename duplicate names correctly', () => {
    const mockMap = { _id: 'map2', size: BoardSize.Small } as Map;
    const player1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;
    const player2 = { socketId: 's2', character: { characterName: 'Hero' } } as Player;

    const created = service.createGame(mockMap, player1);
    const joined = service.joinGame(created.roomId, player2);

    expect(joined.players.length).toBe(2);
    expect(player2.character.characterName).toBe('Hero-2');
  });

  it('should return null if joining non-existent or locked game', () => {
    expect(service.joinGame('invalid', { socketId: 'x' } as Player)).toBeNull();

    const game = service.findGameByRoomId('3728');
    game.isLocked = true;
    expect(service.joinGame('3728', { socketId: 'z' } as Player)).toBeNull();
  });

  it('should remove player and unlock if locked', () => {
    const mockMap = { _id: 'map3', size: BoardSize.Small } as Map;
    const player1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;
    const player2 = {
      socketId: 's2',
      character: { characterName: 'Villain', avatarSelected: { avatar: AvatarEnum.Avatar1 } },
    } as Player;

    const game = service.createGame(mockMap, player1);
    service.joinGame(game.roomId, player2);
    game.isLocked = true;

    const updated = service.removePlayer(game.roomId, 's2');

    expect(updated.players.length).toBe(1);
    expect(updated.isLocked).toBe(false);
    expect(updated.availableAvatars.find(a => a.avatar === AvatarEnum.Avatar1)?.isTaken).toBe(false);
  });

  it('should return null if trying to remove from non-existent game', () => {
    expect(service.removePlayer('badRoom', 's1')).toBeNull();
  });

  it('should not crash if player not found during removal', () => {
    const mockMap = { _id: 'map4', size: BoardSize.Small } as Map;
    const player1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;

    const game = service.createGame(mockMap, player1);
    const updated = service.removePlayer(game.roomId, 'unknown');
    expect(updated.players).toHaveLength(1);
  });

  it('should delete a game', () => {
    service.deleteGame('3728');
    expect(service['games'].find(game => game.roomId === '3728')).toBeUndefined();
  });

  it('should do nothing when deleting non-existent game', () => {
    const before = service['games'].length;
    service.deleteGame('0000');
    expect(service['games'].length).toBe(before);
  });

  it('should list waiting rooms whether open or full, and tell which (3.5.1.5)', () => {
    const open = { roomId: '1', isLocked: false, maxPlayers: 2, players: [{}] } as Game;
    const full = { roomId: '2', isLocked: true, maxPlayers: 2, players: [{}, {}] } as Game;
    service['games'] = [open, full];

    expect(service.listedGames()).toEqual([open, full]);
    expect(service.isFull(open)).toBe(false);
    expect(service.isFull(full)).toBe(true);
  });

  it('should handle name suffix increment properly', () => {
    const mockMap = { _id: 'map5', size: BoardSize.Small } as Map;
    const base = { socketId: 's1', character: { characterName: 'Knight' } } as Player;

    const game = service.createGame(mockMap, base);
    game.players.push(
      { socketId: 's2', character: { characterName: 'Knight-2' } } as Player,
      { socketId: 's3', character: { characterName: 'Knight-3' } } as Player,
    );
    const newPlayer = { socketId: 's4', character: { characterName: 'Knight' } } as Player;
    const setPlayerName = (service as unknown as { setPlayerName: (player: Player, game: Game) => void }).setPlayerName;
    setPlayerName(newPlayer, game);
    expect(newPlayer.character.characterName).toBe('Knight-4');
  });

  it('should fill gap in suffix numbering correctly', () => {
    const mockMap = { _id: 'map6', size: BoardSize.Small } as Map;
    const base = { socketId: 's1', character: { characterName: 'Knight' } } as Player;

    const game = service.createGame(mockMap, base);

    game.players.push(
      { socketId: 's2', character: { characterName: 'Knight-2' } } as Player,
      { socketId: 's3', character: { characterName: 'Knight-4' } } as Player,
    );
    const newPlayer = { socketId: 's5', character: { characterName: 'Knight' } } as Player;
    const setPlayerName = (service as unknown as { setPlayerName: (player: Player, game: Game) => void }).setPlayerName;
    setPlayerName(newPlayer, game);
    expect(newPlayer.character.characterName).toBe('Knight-3');
  });

  it('should not rename if name is unique', () => {
    const mockMap = { _id: 'map7', size: BoardSize.Small } as Map;
    const base = { socketId: 's1', character: { characterName: 'Knight' } } as Player;

    const game = service.createGame(mockMap, base);

    const newPlayer = { socketId: 's2', character: { characterName: 'Mage' } } as Player;
    const setPlayerName = (service as unknown as { setPlayerName: (player: Player, game: Game) => void }).setPlayerName;
    setPlayerName(newPlayer, game);
    expect(newPlayer.character.characterName).toBe('Mage');
  });

  it('should update avatar status correctly', () => {
    const mockMap = { _id: 'map8', size: BoardSize.Small } as Map;
    const p1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;

    const game = service.createGame(mockMap, p1);
    service.updateAvatarStatus(game, AvatarEnum.Avatar1, true);
    expect(game.availableAvatars.find(avatarList => avatarList.avatar === AvatarEnum.Avatar1)?.isTaken).toBe(true);
  });

  it('should set game.isLocked to true when game is already full before joining', () => {
    const mockMap = { _id: 'mapFull', size: BoardSize.Small } as Map;
    const player1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;
    const player2 = { socketId: 's2', character: { characterName: 'Villain' } } as Player;

    const game = service.createGame(mockMap, player1);

    game.maxPlayers = 1;
    game.isLocked = false;

    const result = service.joinGame(game.roomId, player2);

    expect(result).toBe(game);
    expect(result.isLocked).toBe(true);
    expect(result.players.some(player => player.socketId === 's2')).toBe(true);
  });

  it('should do nothing if avatar is not found in updateAvatarStatus', () => {
    const mockMap = { _id: 'mapX', size: BoardSize.Small } as Map;
    const player1 = { socketId: 's1', character: { characterName: 'Hero' } } as Player;

    const game = service.createGame(mockMap, player1);
    service.updateAvatarStatus(game, 'NonExistingAvatar' as unknown as AvatarEnum, true);
    expect(game.availableAvatars.every(avatar => avatar.isTaken === false)).toBe(true);
  });

  it('should break loop when encountering higher suffix number', () => {
    const mockMap = { _id: 'map9', size: BoardSize.Small } as Map;
    const base = { socketId: 's1', character: { characterName: 'Knight' } } as Player;

    const game = service.createGame(mockMap, base);
    game.players.push(
      { socketId: 's2', character: { characterName: 'Knight-5' } } as Player
    );

    const newPlayer = { socketId: 's3', character: { characterName: 'Knight' } } as Player;
    const setPlayerName = (service as unknown as { setPlayerName: (player: Player, game: Game) => void }).setPlayerName;
    setPlayerName(newPlayer, game);
    expect(newPlayer.character.characterName).toBe('Knight-2');
  });

  describe('removeBot', () => {
    it('should return null if game not found', () => {
      const result = service.removeBot('nonExistentRoom', 'bot123');
      expect(result).toBeNull();
    });

    it('should return null if bot not found in game', () => {
      const mockMap = { _id: 'map1', size: BoardSize.Small } as Map;
      const player1 = { socketId: 's1', playerId: 'p1', character: { characterName: 'Hero' } } as Player;

      const game = service.createGame(mockMap, player1);

      const result = service.removeBot(game.roomId, 'nonExistentBot');

      expect(result).toBeNull();
    });

    it('should remove bot and return it', () => {
      const mockMap = { _id: 'map2', size: BoardSize.Small } as Map;
      const player1 = { socketId: 's1', playerId: 'p1', character: { characterName: 'Hero' } } as Player;
      const bot = {
        socketId: '',
        playerId: 'bot123',
        isVirtual: true,
        character: { characterName: 'BotPlayer', avatarSelected: { avatar: AvatarEnum.Avatar2 } },
      } as Player;

      const game = service.createGame(mockMap, player1);
      game.players.push(bot);

      const result = service.removeBot(game.roomId, 'bot123');

      expect(result).toEqual(bot);
      expect(game.players.length).toBe(1);
      expect(game.players.find(p => p.playerId === 'bot123')).toBeUndefined();
    });

    it('should unlock game when removing bot makes it below max players', () => {
      const mockMap = { _id: 'map3', size: BoardSize.Small } as Map;
      const player1 = { socketId: 's1', playerId: 'p1', character: { characterName: 'Hero' } } as Player;
      const bot = {
        socketId: '',
        playerId: 'bot456',
        isVirtual: true,
        character: { characterName: 'BotDefender', avatarSelected: { avatar: AvatarEnum.Avatar3 } },
      } as Player;

      const game = service.createGame(mockMap, player1);
      game.players.push(bot);
      game.isLocked = true;
      game.maxPlayers = 3;

      const result = service.removeBot(game.roomId, 'bot456');

      expect(result).toEqual(bot);
      expect(game.isLocked).toBe(false);
      expect(game.players.length).toBe(1);
    });

    it('should free bot avatar when removing bot', () => {
      const mockMap = { _id: 'map4', size: BoardSize.Small } as Map;
      const player1 = { socketId: 's1', playerId: 'p1', character: { characterName: 'Hero' } } as Player;
      const bot = {
        socketId: '',
        playerId: 'bot789',
        isVirtual: true,
        character: { characterName: 'BotWarrior', avatarSelected: { avatar: AvatarEnum.Avatar4 } },
      } as Player;

      const game = service.createGame(mockMap, player1);
      service.updateAvatarStatus(game, AvatarEnum.Avatar4, true);
      game.players.push(bot);

      const result = service.removeBot(game.roomId, 'bot789');

      expect(result).toEqual(bot);
      expect(game.availableAvatars.find(a => a.avatar === AvatarEnum.Avatar4)?.isTaken).toBe(false);
    });

    it('should handle removing bot without avatar gracefully', () => {
      const mockMap = { _id: 'map6', size: BoardSize.Small } as Map;
      const player1 = { socketId: 's1', playerId: 'p1', character: { characterName: 'Hero' } } as Player;
      const bot = {
        socketId: '',
        playerId: 'bot111',
        isVirtual: true,
        character: { characterName: 'BotNoAvatar' },
      } as Player;

      const game = service.createGame(mockMap, player1);
      game.players.push(bot);

      const result = service.removeBot(game.roomId, 'bot111');

      expect(result).toEqual(bot);
      expect(game.players.length).toBe(1);
    });
  });

  describe('utility functions', () => {

    it('should return the correct team for a player', () => {
      const game = {
        teams: [
          { name: 'A', members: [{ character: { characterName: 'Hero' } }] },
          { name: 'B', members: [{ character: { characterName: 'Villain' } }] }
        ]
      } as unknown as Game;

      expect(service.getTeamOfPlayer(game, 'Hero')).toBe('A');
      expect(service.getTeamOfPlayer(game, 'Villain')).toBe('B');
    });

    it('should return undefined if player not in any team', () => {
      const game = {
        teams: [
          { name: 'A', members: [] },
          { name: 'B', members: [] }
        ]
      } as unknown as Game;

      expect(service.getTeamOfPlayer(game, 'Ghost')).toBeUndefined();
    });

    it('should find a player by name', () => {
      const p1 = { character: { characterName: 'Hero' } } as Player;
      const p2 = { character: { characterName: 'Mage' } } as Player;

      const game = { players: [p1, p2] } as Game;

      expect(service.findPlayer(game, 'Mage')).toBe(p2);
    });

    it('should return null when player not found', () => {
      const game = { players: [] } as Game;
      expect(service.findPlayer(game, 'Unknown')).toBeNull();
    });

    it('should get both current and target players for action', () => {
      const p1 = { character: { characterName: 'Hero' } } as Player;
      const p2 = { character: { characterName: 'Mage' } } as Player;

      const game = { players: [p1, p2] } as Game;

      const result = service.getPlayersForAction(game, 'Hero', 'Mage');

      expect(result.currPlayer).toBe(p1);
      expect(result.targetPlayer).toBe(p2);
    });

    it('should return nulls when players not found in getPlayersForAction', () => {
      const game = { players: [] } as Game;

      const result = service.getPlayersForAction(game, 'A', 'B');

      expect(result.currPlayer).toBeNull();
      expect(result.targetPlayer).toBeNull();
    });

    it('should allow starting a non-CTF game with >= 2 players', () => {
      const game = {
        gameMode: GameType.Classic,
        players: [{}, {}]
      } as Game;

      expect(service.canStartGame(game)).toBe(true);
    });

    it('should forbid starting game with < 2 players', () => {
      const game = {
        gameMode: GameType.Classic,
        players: [{}]
      } as Game;

      expect(service.canStartGame(game)).toBe(false);
    });

    it('should allow CTF game only with even number of players >= 2', () => {
      const g1 = {
        gameMode: GameType.Ctf,
        players: [{}, {}]
      } as Game;

      const g2 = {
        gameMode: GameType.Ctf,
        players: [{}, {}, {}]
      } as Game;

      expect(service.canStartGame(g1)).toBe(true);
      expect(service.canStartGame(g2)).toBe(false);
    });

    it('should return false if game or game.players is missing in canStartGame', () => {
      expect(service.canStartGame(null)).toBe(false);
      expect(service.canStartGame({} as Game)).toBe(false);
    });

  });

  describe('drop-in / drop-out', () => {
    const player = (playerId: string, isActive: boolean, socketId = `socket-${playerId}`) => ({ playerId, isActive, socketId }) as Player;
    let started: Game;

    beforeEach(() => {
      started = {
        ...service['games'][0],
        roomId: 'started',
        maxPlayers: 4,
        hasStarted: true,
        isDropInDropOut: true,
        players: [player('a', true), player('b', true), player('c', false)],
      };
      const waiting = { ...service['games'][0], roomId: 'waiting', isLocked: false, currPlayer: undefined, players: [] };
      service['games'] = [service['games'][0], waiting, started];
    });

    it('should list every waiting room and every started drop-in game', () => {
      expect(service.listedGames().map((game) => game.roomId)).toEqual(['3728', 'waiting', 'started']);
    });

    it('should not list a started game without the option', () => {
      started.isDropInDropOut = false;
      expect(service.canDropIn(started)).toBe(false);
      expect(service.listedGames().map((game) => game.roomId)).toEqual(['3728', 'waiting']);
    });

    it('should keep a full started drop-in game listed, marked full', () => {
      started.maxPlayers = 2;
      expect(service.listedGames().map((game) => game.roomId)).toContain('started');
      // Only the active players hold a seat: the one who left does not count.
      expect(service.isFull(started)).toBe(true);
      started.maxPlayers = 3;
      expect(service.isFull(started)).toBe(false);
    });

    it('should only count active players against the seats', () => {
      expect(service.countActivePlayers(started)).toBe(2);
      started.maxPlayers = 2;
      expect(service.canDropIn(started)).toBe(false);
    });

    it('should find a started game only through an active player socket', () => {
      expect(service.findStartedGameBySocketId('socket-a')).toBe(started);
      expect(service.findStartedGameBySocketId('socket-c')).toBeUndefined();
    });

    it('should hand a recorded departure back once', () => {
      service.recordDeparture('started', 'user', 'c');
      expect(service.takeDeparture('started', 'user')).toBe('c');
      expect(service.takeDeparture('started', 'user')).toBeUndefined();
    });

    it('should forget departures with the game', () => {
      service.recordDeparture('started', 'user', 'c');
      service.deleteGame('started');
      expect(service.takeDeparture('started', 'user')).toBeUndefined();
    });

    it('should not count the excluded player name as taken', () => {
      const returning = { character: { characterName: 'Bob' } } as Player;
      started.players = [returning];
      const incoming = { character: { characterName: 'Bob' } } as Player;
      service.setPlayerName(incoming, started, returning);
      expect(incoming.character.characterName).toBe('Bob');
    });
  });

});
