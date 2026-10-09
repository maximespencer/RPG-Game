import { RoomsService } from '@app/services/rooms/rooms.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { VirtualPlayer } from '@common/interfaces/virtual-player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Socket } from 'socket.io';

describe('WaitingRoomService', () => {
  let service: WaitingRoomService;
  const mockRoomService: Partial<jest.Mocked<RoomsService>> = {
    removePlayer: jest.fn(),
    removeBot: jest.fn(),
    deleteGame: jest.fn(),
    findGameByRoomId: jest.fn(),
  };

  let mockClientSocket: Socket;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaitingRoomService,
        { provide: RoomsService, useValue: mockRoomService },
      ],
    }).compile();
    service = module.get<WaitingRoomService>(WaitingRoomService);
    mockClientSocket = { id: 'socket123' } as unknown as Socket;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('kickPlayer', () => {
    const roomId = 'room1';
    const targetPlayerName = 'player2';

    it('should return GAME_NOT_FOUND if game not found', () => {
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(undefined);

      const result = service.kickPlayer(mockClientSocket, roomId, targetPlayerName);

      expect(result).toEqual({
        error: { code: SocketErrorCode.GAME_NOT_FOUND, message: Messages.GameNotFound },
      });
      expect(mockRoomService.findGameByRoomId).toHaveBeenCalledWith(roomId);
    });

    it('should return NOT_ORGANIZER if client is not organizer', () => {
      const mockGame = {
        players: [{ socketId: 'organizerSocket' }],
      };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockGame as Game);

      const result = service.kickPlayer(mockClientSocket, roomId, targetPlayerName);

      expect(result).toEqual({
        error: { code: SocketErrorCode.NOT_ORGANIZER, message: Messages.NotOrganizer },
      });
    });

    it('should return INVALID_DATA if target player not found', () => {
      const mockGame = {
        players: [{ socketId: mockClientSocket.id, playerId: 'organizer' }],
      };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockGame as unknown as Game);

      const result = service.kickPlayer(mockClientSocket, roomId, 'missingPlayer');

      expect(result).toEqual({
        error: { code: SocketErrorCode.INVALID_DATA, message: Messages.PlayerNotFound },
      });
    });

    it('should refuse to kick the organizer', () => {
      const mockGame = {
        players: [{ socketId: mockClientSocket.id, playerId: 'organizer', isOrganizer: true }],
      };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockGame as unknown as Game);

      const result = service.kickPlayer(mockClientSocket, roomId, 'organizer');

      expect(result).toEqual({ error: { code: SocketErrorCode.INVALID_DATA, message: Messages.CannotKickOrganizer } });
      expect(mockRoomService.removePlayer).not.toHaveBeenCalled();
    });

    it('should remove player and return updatedGame and targetPlayer if valid', () => {
      const targetPlayer = { socketId: 'targetSocket', playerId: 'target', isVirtual: false };
      const mockGame = {
        players: [
          { socketId: mockClientSocket.id, playerId: 'organizer' },
          targetPlayer,
        ],
      };
      const updatedGame = { players: [{ playerId: 'organizer' }] };

      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockGame as unknown as Game);
      mockRoomService.removePlayer?.mockReturnValueOnce(updatedGame as unknown as Game);

      const result = service.kickPlayer(mockClientSocket, roomId, 'target');

      expect(mockRoomService.removePlayer).toHaveBeenCalledWith(roomId, targetPlayer.socketId);
      expect(result).toEqual({ updatedGame, targetPlayer });
    });

    it('should remove bot and return updatedGame and targetPlayer if target is virtual', () => {
      const targetBot = { socketId: 'botSocket', playerId: 'bot1', isVirtual: true };
      const mockGame = {
        players: [
          { socketId: mockClientSocket.id, playerId: 'organizer' },
          targetBot,
        ],
      };

      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockGame as unknown as Game);
      mockRoomService.removeBot?.mockReturnValueOnce(targetBot as unknown as VirtualPlayer);

      const result = service.kickPlayer(mockClientSocket, roomId, 'bot1');

      expect(mockRoomService.removeBot).toHaveBeenCalledWith(roomId, 'bot1');
      expect(result).toEqual({ updatedGame: mockGame, targetPlayer: targetBot });
    });
  });

  describe('playerQuit', () => {
    const roomId = 'room1';
    const socketId = 'socket123';

    it('should return undefined if player not found', () => {
      const mockRoom = { players: [{ socketId: 'otherSocket' }] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);

      const result = service.playerQuit(roomId, socketId);

      expect(mockRoomService.findGameByRoomId).toHaveBeenCalledWith(roomId);
      expect(result).toBeUndefined();
      expect(mockRoomService.removePlayer).not.toHaveBeenCalled();
    });

    it('should return undefined if room not found', () => {
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(undefined);

      const result = service.playerQuit(roomId, socketId);

      expect(result).toBeUndefined();
      expect(mockRoomService.removePlayer).not.toHaveBeenCalled();
    });

    it('should return isOrganizer:true if player is organizer', () => {
      const mockRoom = { players: [{ socketId, isOrganizer: true }] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);

      const result = service.playerQuit(roomId, socketId);

      expect(result).toEqual({ isOrganizer: true });
      expect(mockRoomService.removePlayer).not.toHaveBeenCalled();
    });

    it('should remove player and return updatedGame if player is not organizer', () => {
      const mockRoom = { players: [{ socketId, isOrganizer: false }] };
      const updatedGame = { players: [] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);
      mockRoomService.removePlayer?.mockReturnValueOnce(updatedGame as Game);

      const result = service.playerQuit(roomId, socketId);

      expect(mockRoomService.removePlayer).toHaveBeenCalledWith(roomId, socketId);
      expect(result).toEqual({ updatedGame });
    });
  });

  describe('organizerQuit', () => {
    const roomId = 'room1';
    const socketId = 'socket123';

    it('should return undefined if room not found', () => {
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(undefined);

      const result = service.organizerQuit(roomId, socketId);

      expect(mockRoomService.findGameByRoomId).toHaveBeenCalledWith(roomId);
      expect(mockRoomService.deleteGame).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });

    it('should return undefined if player not found in room', () => {
      const mockRoom = { players: [{ socketId: 'otherSocket', isOrganizer: true }] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);

      const result = service.organizerQuit(roomId, socketId);

      expect(result).toBeUndefined();
      expect(mockRoomService.deleteGame).not.toHaveBeenCalled();
    });

    it('should return undefined if player exists but is not organizer', () => {
      const mockRoom = { players: [{ socketId, isOrganizer: false }] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);

      const result = service.organizerQuit(roomId, socketId);

      expect(result).toBeUndefined();
      expect(mockRoomService.deleteGame).not.toHaveBeenCalled();
    });

    it('should delete game if player is organizer', () => {
      const mockRoom = { players: [{ socketId, isOrganizer: true }] };
      mockRoomService.findGameByRoomId?.mockReturnValueOnce(mockRoom as Game);

      const result = service.organizerQuit(roomId, socketId);

      expect(mockRoomService.deleteGame).toHaveBeenCalledWith(roomId);
      expect(result).toBeUndefined();
    });
  });
});