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
  const mockClient = { id: 'socket123' } as Socket;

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
      ],
    }).compile();

    service = module.get<CharacterFormService>(CharacterFormService);
    roomsService = module.get(RoomsService);
  });

  it('should return error if map or player is missing', () => {
    const result1 = service.createGame(mockClient, undefined, {} as Player);
    const result2 = service.createGame(mockClient, {} as Map, undefined);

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
    const mockPlayer = { character: {} } as unknown as Player;
    const mockGame = { id: 'game1' } as unknown as Game;

    roomsService.createGame.mockReturnValue(mockGame);

    const result = service.createGame(mockClient, mockMap, mockPlayer);

    expect(result.game).toBe(mockGame);
    expect(roomsService.createGame).toHaveBeenCalledWith(mockMap, mockPlayer);
    expect(roomsService.updateAvatarStatus).not.toHaveBeenCalled();
    expect(mockPlayer.socketId).toBe('socket123');
  });

  it('should create a game and update avatar status when avatarSelected exists', () => {
    const mockMap = { id: 'map1' } as unknown as Map;
    const mockPlayer = {
      character: {
        avatarSelected: { avatar: 'Avatar1' },
      },
    } as unknown as Player;
    const mockGame = { id: 'game1' } as unknown as Game;

    roomsService.createGame.mockReturnValue(mockGame);

    const result = service.createGame(mockClient, mockMap, mockPlayer);

    expect(result.game).toBe(mockGame);
    expect(roomsService.createGame).toHaveBeenCalledWith(mockMap, mockPlayer);
    expect(roomsService.updateAvatarStatus).toHaveBeenCalledWith(mockGame, 'Avatar1', true);
    expect(mockPlayer.socketId).toBe('socket123');
  });

  it('should return error if player is missing', () => {
    const result = service.joinGame(mockClient, 'room1', undefined, {} as unknown as Game);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: Messages.InvalidData,
    });
  });

  it('should return error if requested avatar not found', () => {
    const player = { character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { availableAvatars: [{ avatar: 'A2', isTaken: false }] } as unknown as Game;
    const result = service.joinGame(mockClient, 'room1', player, game);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: 'AvatarNotFound',
    });
  });

  it('should return error if requested avatar is already taken', () => {
    const player = { character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { availableAvatars: [{ avatar: 'A1', isTaken: true }] } as unknown as Game;
    const result = service.joinGame(mockClient, 'room1', player, game);
    expect(result.error).toEqual({
      code: SocketErrorCode.INVALID_DATA,
      message: 'AvatarNotFound',
    });
  });

  it('should return error if roomsService.joinGame returns null', () => {
    const player = { character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    roomsService.joinGame.mockReturnValue(null);

    const result = service.joinGame(mockClient, 'room1', player, game);
    expect(game.availableAvatars[0].isTaken).toBe(true);
    expect(result.error).toEqual({
      code: SocketErrorCode.GAME_NOT_FOUND,
      message: Messages.GameNotFound,
    });
    expect(player.socketId).toBe(undefined);
  });

  it('should return updatedGame when joinGame succeeds', () => {
    const player = { character: { avatarSelected: { avatar: 'A1' } } } as unknown as Player;
    const game = { availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    const mockUpdatedGame = { id: 'game1' } as unknown as Game;
    roomsService.joinGame.mockReturnValue(mockUpdatedGame);

    const result = service.joinGame(mockClient, 'room1', player, game);

    expect(result.updatedGame).toBe(mockUpdatedGame);
    expect(roomsService.joinGame).toHaveBeenCalledWith('room1', player);
    expect(game.availableAvatars[0].isTaken).toBe(true);
    expect(player.socketId).toBe('socket123');
  });

  it('should skip avatar check if player has no avatarSelected', () => {
    const player = { character: {} } as unknown as Player;
    const game = { availableAvatars: [{ avatar: 'A1', isTaken: false }] } as unknown as Game;
    const mockUpdatedGame = { id: 'game1' } as unknown as Game;

    roomsService.joinGame.mockReturnValue(mockUpdatedGame);

    const result = service.joinGame(mockClient, 'room1', player, game);

    expect(result.updatedGame).toBe(mockUpdatedGame);
    expect(game.availableAvatars[0].isTaken).toBe(false);
  });

});
