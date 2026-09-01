/* eslint-disable max-lines */
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { VirtualPlayerService } from '@app/services/virtual-player/virtual-player.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { WaitingRoomGateway } from './waiting-room.gateway';

describe('WaitingRoomGateway', () => {
  let gateway: WaitingRoomGateway;
  const mockClient = { id: 'socket123' } as unknown as Socket;

  const mockSocketManager = {
    setServer: jest.fn(),
    joinRoom: jest.fn(),
    emitToSocket: jest.fn(),
    emitToRoom: jest.fn(),
    broadcast: jest.fn(),
    broadcastExcept: jest.fn(),
    leaveRoom: jest.fn(),
    notifyClient: jest.fn(),
    removeAllClients: jest.fn(),
    getSocketById: jest.fn(),
  };

  const mockCharacterFormService = {
    createGame: jest.fn(),
    joinGame: jest.fn(),
  };

  const mockWaitingRoomService = {
    playerQuit: jest.fn(),
    kickPlayer: jest.fn(),
    organizerQuit: jest.fn(),
  };

  const mockRoomsService = {
    findGameByRoomId: jest.fn(),
    sendUnlockedGames: jest.fn(),
  };

  const mockVirtualPlayerService = {
    createVirtualPlayer: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaitingRoomGateway,
        { provide: SocketManagerService, useValue: mockSocketManager },
        { provide: WaitingRoomService, useValue: mockWaitingRoomService },
        { provide: CharacterFormService, useValue: mockCharacterFormService },
        { provide: RoomsService, useValue: mockRoomsService },
        { provide: VirtualPlayerService, useValue: mockVirtualPlayerService },
      ],
    }).compile();

    gateway = module.get(WaitingRoomGateway);
    gateway.server = { emit: jest.fn() } as unknown as Server;
    gateway['emitError'] = jest.fn();
    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();
    gateway['lockGame'] = jest.fn();
    gateway['organizerQuit'] = jest.fn();
  });

  afterEach(() => jest.clearAllMocks());

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  it('should set the server in socketManager on afterInit', () => {
    gateway.afterInit();
    expect(mockSocketManager.setServer).toHaveBeenCalledWith(gateway.server);
  });

  it('should emit error if game not found when pre-joining', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);
    gateway['emitError'] = jest.fn();

    await gateway.handlePreJoinRoom(mockClient, 'room1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound,
    );
    expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
  });

  it('should join room when game exists', async () => {
    const game = { roomId: 'room1' };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    await gateway.handlePreJoinRoom(mockClient, 'room1');

    expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(mockClient, 'room1');
    expect(gateway['emitError']).not.toHaveBeenCalled();
  });

  it('should emit error if characterFormService.createGame returns error', async () => {
    const error = { code: 400, message: 'Invalid data' };
    mockCharacterFormService.createGame.mockReturnValue({ error });

    await gateway.handleCreateGame(mockClient, { selectedMap: {} as Map, player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalled();
    expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
    expect(mockSocketManager.emitToSocket).not.toHaveBeenCalled();
  });

  it('should create game successfully and call all socketManager and emit functions', async () => {
    const game = { roomId: 'room1' };
    mockCharacterFormService.createGame.mockReturnValue({ game });

    await gateway.handleCreateGame(mockClient, { selectedMap: {} as Map, player: {} as Player });

    expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(mockClient, 'room1');
    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.NewGameCreated,
      game
    );
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(game);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  it('should emit error if game not found', () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);

    gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound
    );
  });

  it('should emit GameInaccessible if game is locked', () => {
    mockRoomsService.findGameByRoomId.mockReturnValue({ isLocked: true });

    gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.GameInaccessible,
      Messages.GameLocked
    );
  });

  it('should emit error if joinGame returns error', () => {
    const game = { isLocked: false };
    const error = { code: 401, message: 'Invalid' };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);
    mockCharacterFormService.joinGame.mockReturnValue({ error });

    gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, error.code, error.message);
  });

  it('should handle successful join', () => {
    const updatedGame = {
      roomId: 'room1',
      isLocked: false,
      players: [],
      maxPlayers: 4,
    };
    mockRoomsService.findGameByRoomId.mockReturnValue({ isLocked: false });
    mockCharacterFormService.joinGame.mockReturnValue({ updatedGame });

    gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['lockGame']).toHaveBeenCalledWith(updatedGame, mockClient);
    expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(mockClient, 'room1');
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(updatedGame);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  it('should emit error if service returns error', () => {
    const error = { code: 400, message: 'Invalid' };
    mockWaitingRoomService.kickPlayer.mockReturnValue({ error });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spyGameUnlocked = jest.spyOn(gateway as any, 'emitGameUnlocked');
    gateway.handleKickPlayer(mockClient, { roomId: 'r1', targetPlayerId: 'p1' });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, error.code, error.message);
    expect(mockSocketManager.getSocketById).not.toHaveBeenCalled();
    expect(spyGameUnlocked).not.toHaveBeenCalled();
  });

  it('should handle successful kick', () => {
    const updatedGame = { roomId: 'r1', players: [], availableAvatars: [] };
    const targetPlayer = { socketId: 'target1' };
    mockWaitingRoomService.kickPlayer.mockReturnValue({ updatedGame, targetPlayer });
    mockSocketManager.getSocketById.mockReturnValue({ id: 'target1' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spyGameUnlocked = jest.spyOn(gateway as any, 'emitGameUnlocked');

    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();

    gateway.handleKickPlayer(mockClient, { roomId: 'r1', targetPlayerId: 'p1' });

    expect(mockSocketManager.notifyClient).toHaveBeenCalledWith(
      'target1',
      WaitingRoomEvents.KickedPlayer,
      Messages.PlayerKicked,
    );
    expect(mockSocketManager.leaveRoom).toHaveBeenCalled();
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(updatedGame);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
    expect(spyGameUnlocked).toHaveBeenCalledWith('r1');

  });

  it('should call organizerQuit if organizer leaves', () => {
    mockWaitingRoomService.playerQuit.mockReturnValue({ isOrganizer: true });
    gateway['organizerQuit'] = jest.fn();

    gateway.handlePlayerQuit(mockClient, { roomId: 'r1' });

    expect(gateway['organizerQuit']).toHaveBeenCalledWith(mockClient, { roomId: 'r1' });
    expect(mockSocketManager.leaveRoom).not.toHaveBeenCalled();
  });

  it('should handle normal player quit', () => {
    const updatedGame = { roomId: 'r1', players: [], availableAvatars: [] };
    mockWaitingRoomService.playerQuit.mockReturnValue({ updatedGame });

    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();

    gateway.handlePlayerQuit(mockClient, { roomId: 'r1' });

    expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(mockClient, 'r1');
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(updatedGame);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  it('should emit error if game not found', () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);
    gateway['emitError'] = jest.fn();

    gateway.handleGetPlayers(mockClient, 'r1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound,
    );
  });

  it('should emit players if game exists', () => {
    const game = { players: [{ id: 'p1' }] };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    gateway.handleGetPlayers(mockClient, 'r1');

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.PlayersUpdated,
      game.players,
    );
  });

  it('should emit unlocked games', () => {
    const games = [{ id: 'g1' }];
    mockRoomsService.sendUnlockedGames.mockReturnValue(games);

    gateway.handleGetUnlockedGames(mockClient);

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.UnlockedGamesList,
      games,
    );
  });

  it('should emit error if game not found', () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);
    gateway['emitError'] = jest.fn();

    gateway.handleGetAvailableAvatars(mockClient, 'r1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound,
    );
  });

  it('should emit avatars if game exists', () => {
    const game = { availableAvatars: ['A1', 'A2'] };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    gateway.handleGetAvailableAvatars(mockClient, 'r1');

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.AvailableAvatarsList,
      game.availableAvatars,
    );
  });

  it('should lock and broadcast when max players reached', () => {
    gateway['lockGame'] = WaitingRoomGateway.prototype['lockGame'];
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    const game = { players: [1, 2], maxPlayers: 2, isLocked: false };
    gateway['lockGame'](game as unknown as Game, mockClient);

    expect(game.isLocked).toBe(true);
    expect(mockSocketManager.broadcastExcept).toHaveBeenCalledWith(
      mockClient.id,
      WaitingRoomEvents.GameInaccessible,
      Messages.GameLocked,
    );
  });

  it('should do nothing if below max players', () => {
    const game = { players: [1], maxPlayers: 3, isLocked: false };
    gateway['lockGame'](game as unknown as Game, mockClient);
    expect(mockSocketManager.broadcastExcept).not.toHaveBeenCalled();
  });

  it('should broadcast unlocked games list', () => {
    gateway['broadcastUnlockedGames'] = WaitingRoomGateway.prototype['broadcastUnlockedGames'];
    Object.defineProperty(gateway, 'roomsService', { value: mockRoomsService });
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    const unlocked = [{ id: 'g1' }];
    mockRoomsService.sendUnlockedGames.mockReturnValue(unlocked);

    gateway['broadcastUnlockedGames']();

    expect(mockSocketManager.broadcast).toHaveBeenCalledWith(
      WaitingRoomEvents.UnlockedGamesUpdated,
      unlocked,
    );
  });

  it('should emit both players and avatars to the room', () => {
    gateway['emitPlayersAndAvatars'] = WaitingRoomGateway.prototype['emitPlayersAndAvatars'];
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    const game = { roomId: 'r1', players: ['p1'], availableAvatars: ['A1'] };
    gateway['emitPlayersAndAvatars'](game as unknown as Game);

    expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith(
      'r1',
      WaitingRoomEvents.PlayersUpdated,
      game.players,
    );
    expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith(
      'r1',
      WaitingRoomEvents.AvailableAvatarsList,
      game.availableAvatars,
    );
  });


  it('should emit events and clear room when organizer quits', () => {
    gateway['organizerQuit'] = WaitingRoomGateway.prototype['organizerQuit'];
    Object.defineProperty(gateway, 'waitingRoomService', { value: mockWaitingRoomService });
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });


    const roomId = 'room1';
    const mockSocket = { id: 'socket123' } as unknown as Socket;

    gateway['broadcastUnlockedGames'] = jest.fn();
    gateway['organizerQuit'](mockSocket, { roomId });

    expect(mockWaitingRoomService.organizerQuit).toHaveBeenCalledWith(roomId, mockSocket.id);
    expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith(
      roomId,
      WaitingRoomEvents.OrganizerLeft,
      Messages.OrganizerLeft,
    );
    expect(mockSocketManager.removeAllClients).toHaveBeenCalledWith(roomId);
    expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith(
      roomId,
      WaitingRoomEvents.PlayersUpdated,
      [],
    );
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });


  it('should emit an error event to the client', () => {
    Object.defineProperty(gateway, 'emitError', {
      value: WaitingRoomGateway.prototype['emitError'],
    });

    Object.defineProperty(gateway, 'socketManager', {
      value: mockSocketManager,
    });

    const client = { id: 'socket123' } as unknown as Socket;
    const code = SocketErrorCode.GAME_NOT_FOUND;
    const message = Messages.GameNotFound;

    gateway['emitError'](client, code, message);

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      client,
      WaitingRoomEvents.Error,
      { code, message },
    );
  });

  it('should emit GameAccessible to the room of the game', () => {
    const roomId = 'room123';
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    gateway['emitGameUnlocked'](roomId);

    expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith(
      roomId,
      WaitingRoomEvents.GameAccessible
    );
  });

  it('should emit error if game not found', () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Aggressive });

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound
    );
    expect(mockVirtualPlayerService.createVirtualPlayer).not.toHaveBeenCalled();
  });

  it('should emit GameInaccessible if game is locked', () => {
    const game = { isLocked: true };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Aggressive });

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.GameInaccessible,
      Messages.GameLocked
    );
    expect(mockVirtualPlayerService.createVirtualPlayer).not.toHaveBeenCalled();
  });

  it('should emit error if bot creation fails', () => {
    const game = { isLocked: false, roomId: 'r1' };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);
    mockVirtualPlayerService.createVirtualPlayer.mockReturnValue(null);

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Defensive });

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.INVALID_DATA,
      Messages.NoBotAvatarOrNameAvailable
    );
  });

  it('should handle successful bot join', () => {
    const game = { isLocked: false, roomId: 'r1' };
    const bot = { id: 'bot1', isVirtual: true };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);
    mockVirtualPlayerService.createVirtualPlayer.mockReturnValue(bot);

    gateway['lockGame'] = jest.fn();
    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Aggressive });

    expect(mockVirtualPlayerService.createVirtualPlayer).toHaveBeenCalledWith('r1', ProfileType.Aggressive);
    expect(gateway['lockGame']).toHaveBeenCalledWith(game, mockClient);
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(game);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  describe('handleKickPlayer', () => {
    const mockRoomId = 'room1';
    const mockTargetId = 'targetPlayer1';

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should emit error if waitingRoomService.kickPlayer returns an error', () => {
      const mockError = { code: 'ERROR_CODE', message: 'Something went wrong' };
      mockWaitingRoomService.kickPlayer.mockReturnValue({ error: mockError });

      gateway.handleKickPlayer(mockClient, { roomId: mockRoomId, targetPlayerId: mockTargetId });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, mockError.code, mockError.message);
      expect(mockSocketManager.notifyClient).not.toHaveBeenCalled();
      expect(mockSocketManager.leaveRoom).not.toHaveBeenCalled();
    });

    it('should handle virtual player (no socket operations)', () => {
      const mockGame = { id: mockRoomId };
      const mockTargetPlayer = { isVirtual: true, socketId: '' };
      mockWaitingRoomService.kickPlayer.mockReturnValue({ updatedGame: mockGame, targetPlayer: mockTargetPlayer });

      gateway['emitPlayersAndAvatars'] = jest.fn();
      gateway['broadcastUnlockedGames'] = jest.fn();
      gateway['emitGameUnlocked'] = jest.fn();

      gateway.handleKickPlayer(mockClient, { roomId: mockRoomId, targetPlayerId: mockTargetId });

      expect(mockSocketManager.notifyClient).not.toHaveBeenCalled();
      expect(mockSocketManager.leaveRoom).not.toHaveBeenCalled();
      expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(mockGame);
      expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
      expect(gateway['emitGameUnlocked']).toHaveBeenCalledWith(mockRoomId);
    });

    it('should notify and remove real player from room', () => {
      const mockGame = { id: mockRoomId };
      const mockTargetPlayer = { isVirtual: false, socketId: 'socket2' };
      const mockTargetSocket = { id: 'socket2' };
      mockWaitingRoomService.kickPlayer.mockReturnValue({ updatedGame: mockGame, targetPlayer: mockTargetPlayer });
      mockSocketManager.getSocketById.mockReturnValue(mockTargetSocket);

      gateway['emitPlayersAndAvatars'] = jest.fn();
      gateway['broadcastUnlockedGames'] = jest.fn();
      gateway['emitGameUnlocked'] = jest.fn();

      gateway.handleKickPlayer(mockClient, { roomId: mockRoomId, targetPlayerId: mockTargetId });

      expect(mockSocketManager.notifyClient).toHaveBeenCalledWith(
        mockTargetPlayer.socketId,
        WaitingRoomEvents.KickedPlayer,
        Messages.PlayerKicked
      );
      expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(mockTargetSocket, mockRoomId);
      expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(mockGame);
      expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
      expect(gateway['emitGameUnlocked']).toHaveBeenCalledWith(mockRoomId);
    });
  });
});
