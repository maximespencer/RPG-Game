import { MapState } from '@common/enums/map-state.enum';
import { MapService } from '@app/services/map/map.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Socket } from 'socket.io';
import { CharacterFormService } from './character-form.service';

describe('CharacterFormService', () => {
  let service: CharacterFormService;
  let roomsService: jest.Mocked<RoomsService>;
  const mapService = { getMap: jest.fn() };
  const mockClient = { id: 'socket123', data: { userId: 'user-1' } } as unknown as Socket;
  const identity = { username: 'alice', avatar: 'assets/profile-avatars/profile1.webp', nameColor: 'name-color-gold' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CharacterFormService,
        {
          provide: RoomsService,
          useValue: {
            createGame: jest.fn(),
            updateAvatarStatus: jest.fn(),
            joinGame: jest.fn(),
          },
        },
        { provide: MapService, useValue: mapService },
      ],
    }).compile();

    service = module.get<CharacterFormService>(CharacterFormService);
    roomsService = module.get(RoomsService);
  });

  it('should return error if map or player is missing', () => {
    const result1 = service.createGame(mockClient, undefined, {} as Player, identity);
    const result2 = service.createGame(mockClient, {} as Map, undefined, identity);

    expect(result1.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: Messages.InvalidData,
    });
    expect(result2.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: Messages.InvalidData,
    });
  });

  it('should create a game without avatar', () => {
    const mockMap = { id: 'map1' } as unknown as Map;
    const mockPlayer = { playerId: 'p1', character: {} } as unknown as Player;
    const mockGame = { id: 'game1' } as unknown as Game;

    roomsService.createGame.mockReturnValue(mockGame);

    const result = service.createGame(mockClient, mockMap, mockPlayer, identity);

    expect(result.game).toBe(mockGame);
    expect(roomsService.createGame).toHaveBeenCalledWith(mockMap, mockPlayer, 'user-1', 'public');
    expect(roomsService.updateAvatarStatus).not.toHaveBeenCalled();
    expect(mockPlayer.socketId).toBe('socket123');
  });

  it('should create a game and update avatar status when avatarSelected exists', () => {
    const mockMap = { id: 'map1' } as unknown as Map;
    const mockPlayer = {
      playerId: 'p1',
      character: {
        avatarSelected: { avatar: 'Avatar1' },
      },
    } as unknown as Player;
    const mockGame = { id: 'game1' } as unknown as Game;

    roomsService.createGame.mockReturnValue(mockGame);

    const result = service.createGame(mockClient, mockMap, mockPlayer, identity);

    expect(result.game).toBe(mockGame);
    expect(roomsService.createGame).toHaveBeenCalledWith(mockMap, mockPlayer, 'user-1', 'public');
    expect(roomsService.updateAvatarStatus).toHaveBeenCalledWith(mockGame, 'Avatar1', true);
    expect(mockPlayer.socketId).toBe('socket123');
  });

  it('should make the creator the organizer whatever the client sent', () => {
    const player = { playerId: 'p1', character: {}, isOrganizer: false } as unknown as Player;
    roomsService.createGame.mockReturnValue({ roomId: 'r1' } as Game);

    service.createGame(mockClient, {} as Map, player, identity);

    expect(player.isOrganizer).toBe(true);
  });

  it('should show the player with the account username color', () => {
    const player = { playerId: 'p1', character: {} } as unknown as Player;
    roomsService.createGame.mockReturnValue({ roomId: 'r1' } as Game);

    service.createGame(mockClient, {} as Map, player, identity);

    expect(player.accountNameColor).toBe('name-color-gold');
  });

  it('should never let a joining player claim to be the organizer', () => {
    const player = { playerId: 'p1', character: {}, isOrganizer: true } as unknown as Player;
    roomsService.joinGame.mockReturnValue({ roomId: 'r1' } as Game);

    service.joinGame(mockClient, 'r1', player, { players: [], availableAvatars: [] } as unknown as Game, identity);

    expect(player.isOrganizer).toBe(false);
  });

  it('should return error if player is missing', () => {
    const result = service.joinGame(mockClient, 'room1', undefined, {} as unknown as Game, identity);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: Messages.InvalidData,
    });
  });

  it('should return error if requested avatar not found', () => {
    const player = { playerId: 'p1', character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { players: [], availableAvatars: [{ avatar: 'A2', isTaken: false }] } as unknown as Game;
    const result = service.joinGame(mockClient, 'room1', player, game, identity);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: 'AvatarNotFound',
    });
  });

  it('should return error if requested avatar is already taken', () => {
    const player = { playerId: 'p1', character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { players: [], availableAvatars: [{ avatar: 'A1', isTaken: true }] } as unknown as Game;
    const result = service.joinGame(mockClient, 'room1', player, game, identity);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: 'AvatarNotFound',
    });
  });

  it('should return error if roomsService.joinGame returns null', () => {
    const player = { playerId: 'p1', character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { players: [], availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    roomsService.joinGame.mockReturnValue(null);

    const result = service.joinGame(mockClient, 'room1', player, game, identity);
    expect(game.availableAvatars[0].isTaken).toBe(true);
    expect(result.error).toEqual({
      code: SocketErrorCode.GAME_NOT_FOUND,
      message: Messages.GameNotFound,
    });
    expect(player.socketId).toBe(undefined);
  });

  it('should return updatedGame when joinGame succeeds', () => {
    const player = { playerId: 'p1', character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { players: [], availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    const mockUpdatedGame = { id: 'game1' } as unknown as Game;
    roomsService.joinGame.mockReturnValue(mockUpdatedGame);

    const result = service.joinGame(mockClient, 'room1', player, game, identity);

    expect(result.updatedGame).toBe(mockUpdatedGame);
    expect(roomsService.joinGame).toHaveBeenCalledWith('room1', player);
    expect(game.availableAvatars[0].isTaken).toBe(true);
    expect(player.socketId).toBe('socket123');
  });

  describe('findPlayableMap', () => {
    const stored = (state: MapState, ownerId: string | null) => ({ _id: 'map1', state, ownerId });

    it('should return the stored map to a player allowed to use it', async () => {
      const map = stored(MapState.Public, 'owner-1');
      mapService.getMap.mockResolvedValue(map);

      await expect(service.findPlayableMap('map1', 'other-1')).resolves.toBe(map);
      expect(mapService.getMap).toHaveBeenCalledWith('map1');
    });

    it.each([
      [MapState.Public, 'owner-1', 'other-1', true], // 3.6.2.7
      [MapState.Shared, 'owner-1', 'other-1', true], // 3.6.2.14
      [MapState.Private, 'owner-1', 'owner-1', true],
      [MapState.Private, 'owner-1', 'other-1', false], // 3.6.2.10
    ])('%s map owned by %s, requested by %s → playable: %s', async (state, ownerId, userId, playable) => {
      mapService.getMap.mockResolvedValue(stored(state, ownerId));

      const result = await service.findPlayableMap('map1', userId);

      expect(result !== null).toBe(playable);
    });

    it('should refuse an unknown or malformed id', async () => {
      mapService.getMap.mockRejectedValue(new Error('not found'));

      await expect(service.findPlayableMap('nope', 'user-1')).resolves.toBeNull();
    });

    it('should refuse a missing id without querying', async () => {
      mapService.getMap.mockClear();

      await expect(service.findPlayableMap(undefined, 'user-1')).resolves.toBeNull();
      expect(mapService.getMap).not.toHaveBeenCalled();
    });
  });

  describe('playerId', () => {
    it.each([undefined, '', '   ', true])('should refuse to create a game with playerId %p', (playerId) => {
      const player = { playerId, character: {} } as unknown as Player;

      const result = service.createGame(mockClient, {} as Map, player, identity);

      expect(result.error).toEqual({ code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData });
      expect(roomsService.createGame).not.toHaveBeenCalled();
    });

    it('should refuse to join without a playerId', () => {
      const player = { character: {} } as unknown as Player;

      const result = service.joinGame(mockClient, 'room1', player, { players: [], availableAvatars: [] } as unknown as Game, identity);

      expect(result.error).toEqual({ code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData });
      expect(roomsService.joinGame).not.toHaveBeenCalled();
    });

    it('should refuse a playerId already used in the game, without taking its avatar', () => {
      const player = { playerId: 'p1', character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
      const game = { players: [{ playerId: 'p1' }], availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;

      const result = service.joinGame(mockClient, 'room1', player, game, identity);

      expect(result.error).toEqual({ code: SocketErrorCode.INVALID_DATA, message: Messages.DuplicatePlayer });
      expect(game.availableAvatars[0].isTaken).toBe(false);
      expect(roomsService.joinGame).not.toHaveBeenCalled();
    });
  });

  describe('account identity (3.5.1.9, 3.4.1.4)', () => {
    it('should name the organizer after its account and attach its avatar, whatever the client sent', () => {
      const player = { playerId: 'p1', character: { characterName: 'Zylar Vex' }, accountAvatar: 'forged' } as unknown as Player;
      roomsService.createGame.mockReturnValue({ roomId: 'r1' } as Game);

      service.createGame(mockClient, {} as Map, player, identity);

      expect(player.character.characterName).toBe('alice');
      expect(player.accountAvatar).toBe(identity.avatar);
    });

    it('should name a joining player after its account before the room checks its name', () => {
      const player = { playerId: 'p1', character: { characterName: 'Zylar Vex' } } as unknown as Player;
      roomsService.joinGame.mockImplementation((_roomId, joined) => {
        expect(joined.character.characterName).toBe('alice');
        return { roomId: 'r1' } as Game;
      });

      service.joinGame(mockClient, 'r1', player, { players: [], availableAvatars: [] } as unknown as Game, identity);

      expect(player.accountAvatar).toBe(identity.avatar);
    });

    it('should refuse a player without a character', () => {
      const result = service.createGame(mockClient, {} as Map, { playerId: 'p1' } as unknown as Player, identity);

      expect(result.error).toEqual({ code: SocketErrorCode.INVALID_DATA, message: Messages.InvalidData });
    });
  });

  it('should skip avatar check if player has no avatarSelected', () => {
    const player = { playerId: 'p1', character: {} } as unknown as Player;
    const game = { players: [], availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    const mockUpdatedGame = { id: 'game1' } as unknown as Game;

    roomsService.joinGame.mockReturnValue(mockUpdatedGame);

    const result = service.joinGame(mockClient, 'room1', player, game, identity);

    expect(result.updatedGame).toBe(mockUpdatedGame);
    expect(game.availableAvatars[0].isTaken).toBe(false);
  });

});
