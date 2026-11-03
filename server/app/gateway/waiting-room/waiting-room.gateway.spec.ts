import { BlocksService } from '@app/services/blocks/blocks.service';
import { FriendshipsService } from '@app/services/friendships/friendships.service';
/* eslint-disable max-lines */
import { AuthService } from '@app/services/auth/auth.service';
import { CharacterFormService } from '@app/services/character-form/character-form.service';
import { ChatHistoryRepository } from '@app/services/chat-history/chat-history.repository';
import { EntryFeeService } from '@app/services/entry-fee/entry-fee.service';
import { GameAccessService } from '@app/services/game-access/game-access.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { SocketManagerService } from '@app/services/socket-manager/socket-manager.service';
import { VirtualPlayerService } from '@app/services/virtual-player/virtual-player.service';
import { WaitingRoomService } from '@app/services/waiting-room/waiting-room.service';
import { UserStatisticsService } from '@app/services/user-statistics/user-statistics.service';
import { WalletService } from '@app/services/wallet/wallet.service';
import { ProfileType } from '@common/enums/profile-type.enum';
import { SocketErrorCode } from '@common/enums/socket-error-codes.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { Subject } from 'rxjs';
import { Messages } from '@common/enums/waiting-room-message.enum';
import { Game } from '@common/interfaces/game.interface';
import { Map } from '@common/interfaces/map.interface';
import { Player } from '@common/interfaces/player.interface';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { WaitingRoomGateway } from './waiting-room.gateway';

describe('WaitingRoomGateway', () => {
  let gateway: WaitingRoomGateway;
  const mockClient = { id: 'socket123', data: { userId: 'user1' } } as unknown as Socket;
  const anonymousClient = { id: 'anon', data: {} } as unknown as Socket;
  const storedMap = { _id: 'map1', state: 'public', ownerId: null, size: 10 } as unknown as Map;

  const mockSocketManager = {
    setServer: jest.fn(),
    joinRoom: jest.fn(),
    emitToSocket: jest.fn(),
    emitToRoom: jest.fn(),
    broadcast: jest.fn(),
    broadcastExcept: jest.fn(),
    emitToRoomExcept: jest.fn(),
    leaveRoom: jest.fn(),
    notifyClient: jest.fn(),
    removeAllClients: jest.fn(),
    getSocketById: jest.fn(),
  };

  const mockCharacterFormService = {
    createGame: jest.fn(),
    joinGame: jest.fn(),
    findPlayableMap: jest.fn(),
  };

  const mockWaitingRoomService = {
    playerQuit: jest.fn(),
    kickPlayer: jest.fn(),
    organizerQuit: jest.fn(),
  };

  const deletedRooms = new Subject<string>();

  const mockChatHistory = {
    deleteGameChannel: jest.fn().mockResolvedValue(undefined),
  };

  const mockRoomsService = {
    deletedRooms,
    findGameByRoomId: jest.fn(),
    findWaitingGameBySocketId: jest.fn(),
    listedGames: jest.fn(),
  };

  const mockGameAccessService = {
    canAccess: jest.fn().mockResolvedValue(true),
    warnBeforeEntry: jest.fn().mockResolvedValue(false),
    blockedFrom: jest.fn().mockResolvedValue(false),
    getVisibleJoinableGames: jest.fn(),
  };

  const identity = { username: 'alice', avatar: 'assets/profile-avatars/profile1.webp' };
  const mockAuthService = {
    getAccountIdentity: jest.fn(),
  };

  const mockWalletService = {
    ownsAvatar: jest.fn(),
  };

  const mockEntryFeeService = {
    debit: jest.fn(),
    refund: jest.fn(),
    recordPayment: jest.fn(),
    refundPlayer: jest.fn(),
    refundRoom: jest.fn(),
  };

  const mockVirtualPlayerService = {
    createVirtualPlayer: jest.fn(),
  };

  const mockUserStatisticsService = {
    registerParticipant: jest.fn(),
    hasParticipant: jest.fn().mockReturnValue(false),
    removeWaitingParticipant: jest.fn(),
    cancelGame: jest.fn(),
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
        { provide: UserStatisticsService, useValue: mockUserStatisticsService },
        { provide: AuthService, useValue: mockAuthService },
        { provide: ChatHistoryRepository, useValue: mockChatHistory },
        { provide: WalletService, useValue: mockWalletService },
        { provide: GameAccessService, useValue: mockGameAccessService },
        { provide: EntryFeeService, useValue: mockEntryFeeService },
      ],
    }).compile();

    gateway = module.get(WaitingRoomGateway);
    gateway.server = { emit: jest.fn() } as unknown as Server;
    gateway['emitError'] = jest.fn();
    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();
    gateway['lockGame'] = jest.fn();
    gateway['organizerQuit'] = jest.fn();
    mockCharacterFormService.findPlayableMap.mockResolvedValue(storedMap);
    mockAuthService.getAccountIdentity.mockResolvedValue(identity);
    mockWalletService.ownsAvatar.mockResolvedValue(true);
    mockEntryFeeService.debit.mockResolvedValue(null);
    mockEntryFeeService.refund.mockResolvedValue(undefined);
    mockRoomsService.findWaitingGameBySocketId.mockReturnValue(undefined);
    mockGameAccessService.canAccess.mockResolvedValue(true);
  });

  afterEach(() => jest.clearAllMocks());

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  it('should set the server in socketManager on afterInit', () => {
    gateway.afterInit();
    expect(mockSocketManager.setServer).toHaveBeenCalledWith(gateway.server);
  });

  it('should refresh every game list when a game is deleted, whatever ended it', () => {
    gateway.afterInit();

    deletedRooms.next('room1');

    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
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

  it('should not join a friends-only room when access is denied', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1' });
    mockGameAccessService.canAccess.mockResolvedValue(false);

    await gateway.handlePreJoinRoom(mockClient, 'room1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED,
      Messages.FriendsOnlyAccessDenied,
    );
    expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
  });

  describe('leaving other character-form channels', () => {
    const games: Record<string, unknown> = {
      formRoom: { roomId: 'formRoom', players: [{ socketId: 'someoneElse' }] },
      myRoom: { roomId: 'myRoom', players: [{ socketId: 'socket123' }] },
      target: { roomId: 'target', players: [] },
    };
    const rooms = new Set(['socket123', 'general', 'formRoom', 'myRoom']);
    const client = { id: 'socket123', data: { userId: 'user1' }, rooms } as unknown as Socket;

    beforeEach(() => mockRoomsService.findGameByRoomId.mockImplementation((id: string) => games[id]));

    it('should leave rooms it only browsed when opening another room form', async () => {
      await gateway.handlePreJoinRoom(client, 'target');

      expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(client, 'formRoom');
      expect(mockSocketManager.leaveRoom).not.toHaveBeenCalledWith(client, 'myRoom');
      expect(mockSocketManager.leaveRoom).not.toHaveBeenCalledWith(client, 'general');
      expect(mockSocketManager.leaveRoom).not.toHaveBeenCalledWith(client, 'socket123');
      expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(client, 'target');
    });

    it('should leave rooms it only browsed when joining a game', async () => {
      mockCharacterFormService.joinGame.mockReturnValue({ updatedGame: games.target });

      await gateway.handleJoinGame(client, { roomId: 'target', player: {} as Player });

      expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(client, 'formRoom');
    });

    it('should leave rooms it only browsed when creating a game', async () => {
      mockCharacterFormService.createGame.mockReturnValue({ game: { roomId: 'newRoom', players: [] } });

      await gateway.handleCreateGame(client, { selectedMap: storedMap, player: {} as Player });

      expect(mockSocketManager.leaveRoom).toHaveBeenCalledWith(client, 'formRoom');
    });
  });

  it('should emit error if characterFormService.createGame returns error', async () => {
    const error = { code: 400, message: 'Invalid data' };
    mockCharacterFormService.createGame.mockReturnValue({ error });

    await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalled();
    expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
    expect(mockSocketManager.emitToSocket).not.toHaveBeenCalled();
  });

  it('should refuse to create a game with an exclusive avatar the account has not bought', async () => {
    mockWalletService.ownsAvatar.mockResolvedValue(false);

    await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.AvatarNotOwned);
    expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
  });

  it('should refuse to join with an exclusive avatar the account has not bought', async () => {
    mockWalletService.ownsAvatar.mockResolvedValue(false);

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.AvatarNotOwned);
    expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
  });

  it('should create game successfully and call all socketManager and emit functions', async () => {
    const game = { roomId: 'room1' };
    const player = { playerId: 'player-1' } as Player;
    mockCharacterFormService.createGame.mockReturnValue({ game });

    await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player });

    expect(mockUserStatisticsService.registerParticipant).toHaveBeenCalledWith('room1', 'user1', 'player-1', 'socket123');
    expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(mockClient, 'room1');
    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.NewGameCreated,
      game
    );
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(game);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  it('should emit error if game not found', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound
    );
  });

  describe('entry fee', () => {
    const ENTRY_FEE = 25;
    const ABOVE_BALANCE = 9999;
    const NEGATIVE_FEE = -5;
    const FRACTIONAL_FEE = 2.5;
    const insufficientFunds = { code: SocketErrorCode.INSUFFICIENT_FUNDS, message: Messages.InsufficientFundsForEntry };
    const player = { playerId: 'player-1' } as Player;

    it('debits the organizer the price they set before creating the game', async () => {
      const game = { roomId: 'room1' } as Game;
      mockCharacterFormService.createGame.mockReturnValue({ game });

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player, entryFee: ENTRY_FEE });

      expect(mockEntryFeeService.debit).toHaveBeenCalledWith('user1', ENTRY_FEE);
      expect(game.entryFee).toBe(ENTRY_FEE);
      expect(mockEntryFeeService.recordPayment).toHaveBeenCalledWith('room1', 'user1', 'player-1', ENTRY_FEE);
    });

    it('refuses a price that is negative or not an integer', async () => {
      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player, entryFee: NEGATIVE_FEE });
      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player, entryFee: FRACTIONAL_FEE });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.InvalidEntryFee);
      expect(mockEntryFeeService.debit).not.toHaveBeenCalled();
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });

    it('refuses a price above the organizer balance', async () => {
      mockEntryFeeService.debit.mockResolvedValue(insufficientFunds);

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player, entryFee: ABOVE_BALANCE });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, insufficientFunds.code, insufficientFunds.message);
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });

    it('gives the organizer their fee back when the game cannot be created', async () => {
      mockCharacterFormService.createGame.mockReturnValue({ error: { code: SocketErrorCode.INVALID_DATA, message: 'Invalid' } });

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player, entryFee: ENTRY_FEE });

      expect(mockEntryFeeService.refund).toHaveBeenCalledWith('user1', ENTRY_FEE);
      expect(mockEntryFeeService.recordPayment).not.toHaveBeenCalled();
    });

    it('debits a joining player before the waiting room', async () => {
      const game = { roomId: 'room1', isLocked: false, entryFee: ENTRY_FEE };
      mockRoomsService.findGameByRoomId.mockReturnValue(game);
      mockCharacterFormService.joinGame.mockReturnValue({ updatedGame: { ...game, players: [], maxPlayers: 4 } });

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player });

      expect(mockEntryFeeService.debit).toHaveBeenCalledWith('user1', ENTRY_FEE);
      expect(mockEntryFeeService.recordPayment).toHaveBeenCalledWith('room1', 'user1', 'player-1', ENTRY_FEE);
      expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(mockClient, WaitingRoomEvents.JoinedGame, expect.anything());
    });

    it('keeps a player who cannot pay out of the waiting room', async () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false, entryFee: ENTRY_FEE });
      mockEntryFeeService.debit.mockResolvedValue(insufficientFunds);

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, insufficientFunds.code, insufficientFunds.message);
      expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
    });

    it('gives the fee back when the game filled up during the debit', async () => {
      const game = { roomId: 'room1', isLocked: false, entryFee: ENTRY_FEE };
      mockRoomsService.findGameByRoomId.mockReturnValue(game);
      mockEntryFeeService.debit.mockImplementation(async () => {
        game.isLocked = true;
        return null;
      });

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player });

      expect(mockEntryFeeService.refund).toHaveBeenCalledWith('user1', ENTRY_FEE);
      expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(mockClient, WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
      expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
    });

    it('gives the fee back to a player leaving the waiting room', () => {
      const players = [{ playerId: 'player-1', socketId: 'socket123' }];
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', hasStarted: false, players });
      mockWaitingRoomService.playerQuit.mockReturnValue({ updatedGame: { roomId: 'room1', players: [] } });

      gateway.handlePlayerQuit(mockClient, { roomId: 'room1' });

      expect(mockEntryFeeService.refundPlayer).toHaveBeenCalledWith('room1', 'player-1');
    });

    it('gives the fee back to a kicked player', () => {
      const targetPlayer = { playerId: 'player-2', socketId: 'socket-2', isVirtual: false };
      mockWaitingRoomService.kickPlayer.mockReturnValue({ updatedGame: { roomId: 'room1', players: [] }, targetPlayer });

      gateway.handleKickPlayer(mockClient, { roomId: 'room1', targetPlayerId: 'player-2' });

      expect(mockEntryFeeService.refundPlayer).toHaveBeenCalledWith('room1', 'player-2');
    });

    it('gives everyone their fee back when the organizer cancels the game', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', hasStarted: false });
      gateway['organizerQuit'] = WaitingRoomGateway.prototype['organizerQuit'];

      gateway['organizerQuit'](mockClient, { roomId: 'room1' });

      expect(mockEntryFeeService.refundRoom).toHaveBeenCalledWith('room1');
    });
  });

  it('should reject a second match participant for the authenticated account', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue({ isLocked: false });
    mockUserStatisticsService.hasParticipant.mockReturnValueOnce(true);

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: { playerId: 'player-new' } as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.DuplicatePlayer);
    expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
  });

  it('should emit GameInaccessible if game is locked', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue({ isLocked: true });

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.GameInaccessible,
      Messages.GameLocked
    );
  });

  it('should recheck friends-only access immediately before joining', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false });
    mockGameAccessService.canAccess.mockResolvedValue(false);

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.FRIENDS_ONLY_ACCESS_DENIED,
      Messages.FriendsOnlyAccessDenied,
    );
    expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
  });

  it('should emit error if joinGame returns error', async () => {
    const game = { isLocked: false };
    const error = { code: 401, message: 'Invalid' };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);
    mockCharacterFormService.joinGame.mockReturnValue({ error });

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, error.code, error.message);
  });

  it('should handle successful join', async () => {
    const updatedGame = {
      roomId: 'room1',
      isLocked: false,
      players: [],
      maxPlayers: 4,
    };
    mockRoomsService.findGameByRoomId.mockReturnValue({ isLocked: false });
    mockCharacterFormService.joinGame.mockReturnValue({ updatedGame });
    const player = { playerId: 'player-1' } as Player;

    await gateway.handleJoinGame(mockClient, { roomId: 'room1', player });

    expect(mockUserStatisticsService.registerParticipant).toHaveBeenCalledWith('room1', 'user1', 'player-1', 'socket123');
    expect(gateway['lockGame']).toHaveBeenCalledWith(updatedGame);
    expect(mockSocketManager.joinRoom).toHaveBeenCalledWith(mockClient, 'room1');
    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(mockClient, WaitingRoomEvents.JoinedGame, updatedGame);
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
    const targetPlayer = { socketId: 'target1', playerId: 'player-target' };
    mockWaitingRoomService.kickPlayer.mockReturnValue({ updatedGame, targetPlayer });
    mockSocketManager.getSocketById.mockReturnValue({ id: 'target1' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spyGameUnlocked = jest.spyOn(gateway as any, 'emitGameUnlocked');

    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();

    gateway.handleKickPlayer(mockClient, { roomId: 'r1', targetPlayerId: 'p1' });

    expect(mockUserStatisticsService.removeWaitingParticipant).toHaveBeenCalledWith('r1', targetPlayer.playerId);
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

  describe('handleDisconnect', () => {
    it('should quit the waiting room the disconnected socket was in', () => {
      mockRoomsService.findWaitingGameBySocketId.mockReturnValue({ roomId: 'r1' });
      const quitSpy = jest.spyOn(gateway, 'handlePlayerQuit').mockImplementation();

      gateway.handleDisconnect(mockClient);

      expect(mockRoomsService.findWaitingGameBySocketId).toHaveBeenCalledWith('socket123');
      expect(quitSpy).toHaveBeenCalledWith(mockClient, { roomId: 'r1' });
    });

    it('should do nothing when the socket is in no waiting room', () => {
      mockRoomsService.findWaitingGameBySocketId.mockReturnValue(undefined);
      const quitSpy = jest.spyOn(gateway, 'handlePlayerQuit');

      gateway.handleDisconnect(mockClient);

      expect(quitSpy).not.toHaveBeenCalled();
    });
  });

  it('should emit error if game not found', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);
    gateway['emitError'] = jest.fn();

    await gateway.handleGetPlayers(mockClient, 'r1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound,
    );
  });

  it('should emit players if game exists', async () => {
    const game = { players: [{ id: 'p1' }] };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    await gateway.handleGetPlayers(mockClient, 'r1');

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.PlayersUpdated,
      game.players,
    );
  });

  it('should emit unlocked games', async () => {
    const games = [{ id: 'g1' }];
    mockGameAccessService.getVisibleJoinableGames.mockResolvedValue(games);

    await gateway.handleGetUnlockedGames(mockClient);

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.UnlockedGamesList,
      games,
    );
    expect(mockGameAccessService.getVisibleJoinableGames).toHaveBeenCalledWith('user1');
  });

  it('should emit error if game not found', async () => {
    mockRoomsService.findGameByRoomId.mockReturnValue(null);
    gateway['emitError'] = jest.fn();

    await gateway.handleGetAvailableAvatars(mockClient, 'r1');

    expect(gateway['emitError']).toHaveBeenCalledWith(
      mockClient,
      SocketErrorCode.GAME_NOT_FOUND,
      Messages.GameNotFound,
    );
  });

  it('should emit avatars if game exists', async () => {
    const game = { availableAvatars: ['A1', 'A2'] };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    await gateway.handleGetAvailableAvatars(mockClient, 'r1');

    expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(
      mockClient,
      WaitingRoomEvents.AvailableAvatarsList,
      game.availableAvatars,
    );
  });

  it('should lock and broadcast when max players reached', () => {
    gateway['lockGame'] = WaitingRoomGateway.prototype['lockGame'];
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    const game = { roomId: 'r1', players: [{ socketId: 'a' }, { socketId: 'b' }, { socketId: '' }], maxPlayers: 2, isLocked: false };
    gateway['lockGame'](game as unknown as Game);

    expect(game.isLocked).toBe(true);
    // Only sockets still on that room's character form hear about it, never the whole server.
    expect(mockSocketManager.emitToRoomExcept).toHaveBeenCalledWith('r1', ['a', 'b'], WaitingRoomEvents.GameInaccessible, Messages.GameLocked);
    expect(mockSocketManager.broadcastExcept).not.toHaveBeenCalled();
  });

  it('should do nothing if below max players', () => {
    const game = { players: [1], maxPlayers: 3, isLocked: false };
    gateway['lockGame'](game as unknown as Game);
    expect(mockSocketManager.emitToRoomExcept).not.toHaveBeenCalled();
  });

  it('should broadcast unlocked games list', () => {
    gateway['broadcastUnlockedGames'] = WaitingRoomGateway.prototype['broadcastUnlockedGames'];
    Object.defineProperty(gateway, 'roomsService', { value: mockRoomsService });
    Object.defineProperty(gateway, 'socketManager', { value: mockSocketManager });

    gateway['broadcastUnlockedGames']();

    expect(mockSocketManager.broadcast).toHaveBeenCalledWith(WaitingRoomEvents.GamesChanged, undefined);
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
    expect(mockChatHistory.deleteGameChannel).toHaveBeenCalledWith(roomId);
    expect(mockUserStatisticsService.cancelGame).toHaveBeenCalledWith(roomId);
    // The organizer is the one leaving: telling it "the organizer left" flashed an error on its own screen.
    expect(mockSocketManager.emitToRoomExcept).toHaveBeenCalledWith(
      roomId,
      [mockSocket.id],
      WaitingRoomEvents.OrganizerLeft,
      Messages.OrganizerLeft,
    );
    expect(mockSocketManager.emitToRoom).not.toHaveBeenCalledWith(roomId, WaitingRoomEvents.OrganizerLeft, expect.anything());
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
    const game = { isLocked: true, players: [{ isOrganizer: true, socketId: 'socket123' }] };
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
    const game = { isLocked: false, roomId: 'r1', players: [{ isOrganizer: true, socketId: 'socket123' }] };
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
    const game = { isLocked: false, roomId: 'r1', players: [{ isOrganizer: true, socketId: 'socket123' }] };
    const bot = { id: 'bot1', isVirtual: true };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);
    mockVirtualPlayerService.createVirtualPlayer.mockReturnValue(bot);

    gateway['lockGame'] = jest.fn();
    gateway['emitPlayersAndAvatars'] = jest.fn();
    gateway['broadcastUnlockedGames'] = jest.fn();

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Aggressive });

    expect(mockVirtualPlayerService.createVirtualPlayer).toHaveBeenCalledWith('r1', ProfileType.Aggressive);
    expect(gateway['lockGame']).toHaveBeenCalledWith(game);
    expect(gateway['emitPlayersAndAvatars']).toHaveBeenCalledWith(game);
    expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
  });

  it('should refuse a bot from a socket that is not the organizer', () => {
    const players = [{ isOrganizer: true, socketId: 'organizer' }, { isOrganizer: false, socketId: 'socket123' }];
    const game = { isLocked: false, roomId: 'r1', players };
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    gateway.handleJoinBot(mockClient, { roomId: 'r1', profile: ProfileType.Aggressive });

    expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.NOT_ORGANIZER, Messages.NotOrganizer);
    expect(mockVirtualPlayerService.createVirtualPlayer).not.toHaveBeenCalled();
  });

  describe('sockets that never logged in', () => {
    const expectRefused = () => {
      expect(gateway['emitError']).toHaveBeenCalledWith(anonymousClient, SocketErrorCode.NOT_AUTHENTICATED, Messages.NotAuthenticated);
      expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
    };

    it('should not create a game', async () => {
      await gateway.handleCreateGame(anonymousClient, { selectedMap: storedMap, player: {} as Player });

      expectRefused();
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });

    it('should not open a room form', async () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1' });

      await gateway.handlePreJoinRoom(anonymousClient, 'room1');

      expectRefused();
    });

    it('should not join a game', async () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false });

      await gateway.handleJoinGame(anonymousClient, { roomId: 'room1', player: {} as Player });

      expectRefused();
      expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
    });
  });

  describe('one waiting room per socket', () => {
    beforeEach(() => mockRoomsService.findWaitingGameBySocketId.mockReturnValue({ roomId: 'already' }));

    it('should not create a second game', async () => {
      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.AlreadyInWaitingRoom);
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });

    it('should not join another game, or the same one twice', async () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false });

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.AlreadyInWaitingRoom);
      expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
    });
  });

  describe('map used to create a game', () => {
    it('should create the game from the stored map, not the one the client sent', async () => {
      const forged = { _id: 'map1', state: 'public', ownerId: null, size: 999 } as unknown as Map;
      mockCharacterFormService.createGame.mockReturnValue({ game: { roomId: 'room1' } });

      await gateway.handleCreateGame(mockClient, { selectedMap: forged, player: {} as Player });

      expect(mockCharacterFormService.findPlayableMap).toHaveBeenCalledWith('map1', 'user1');
      expect(mockCharacterFormService.createGame).toHaveBeenCalledWith(mockClient, storedMap, {}, identity, 'public');
    });

    it('should refuse a map that is not playable', async () => {
      mockCharacterFormService.findPlayableMap.mockResolvedValue(null);

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.MapUnavailable);
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });
  });

  describe('account identity', () => {
    it('should create the game with the account read from the socket session', async () => {
      mockCharacterFormService.createGame.mockReturnValue({ game: { roomId: 'room1' } });

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

      expect(mockAuthService.getAccountIdentity).toHaveBeenCalledWith('user1');
      expect(mockCharacterFormService.createGame).toHaveBeenCalledWith(mockClient, storedMap, {}, identity, 'public');
    });

    it('should join with the account read from the socket session', async () => {
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false });
      mockCharacterFormService.joinGame.mockReturnValue({ updatedGame: { roomId: 'room1', players: [] } });

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

      expect(mockCharacterFormService.joinGame).toHaveBeenCalledWith(mockClient, 'room1', {}, { roomId: 'room1', isLocked: false }, identity);
    });

    it('should refuse to create a game when the profile cannot be read', async () => {
      mockAuthService.getAccountIdentity.mockRejectedValue(new Error('down'));

      await gateway.handleCreateGame(mockClient, { selectedMap: storedMap, player: {} as Player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.ProfileUnavailable);
      expect(mockCharacterFormService.createGame).not.toHaveBeenCalled();
    });

    it('should refuse to join when the profile cannot be read', async () => {
      mockAuthService.getAccountIdentity.mockRejectedValue(new Error('down'));
      mockRoomsService.findGameByRoomId.mockReturnValue({ roomId: 'room1', isLocked: false });

      await gateway.handleJoinGame(mockClient, { roomId: 'room1', player: {} as Player });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.INVALID_DATA, Messages.ProfileUnavailable);
      expect(mockCharacterFormService.joinGame).not.toHaveBeenCalled();
    });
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

  describe('handleSetDropInDropOut', () => {
    const organizerClient = { id: 'org', data: { userId: 'u' } } as unknown as Socket;
    let game: Game;

    beforeEach(() => {
      game = { roomId: 'room1', players: [{ socketId: 'org', isOrganizer: true } as Player] } as unknown as Game;
      mockRoomsService.findGameByRoomId.mockReturnValue(game);
    });

    it('should let the organizer turn the option on and tell the room', () => {
      gateway.handleSetDropInDropOut(organizerClient, { roomId: 'room1', enabled: true });

      expect(game.isDropInDropOut).toBe(true);
      expect(mockSocketManager.emitToRoom).toHaveBeenCalledWith('room1', WaitingRoomEvents.DropInDropOutUpdated, true);
      expect(gateway['broadcastUnlockedGames']).toHaveBeenCalled();
    });

    it('should refuse anyone but the organizer', () => {
      gateway.handleSetDropInDropOut(mockClient, { roomId: 'room1', enabled: true });

      expect(gateway['emitError']).toHaveBeenCalledWith(mockClient, SocketErrorCode.NOT_ORGANIZER, Messages.NotOrganizer);
      expect(game.isDropInDropOut).toBeUndefined();
    });

    it('should refuse a change once the game started', () => {
      game.hasStarted = true;
      game.isDropInDropOut = true;

      gateway.handleSetDropInDropOut(organizerClient, { roomId: 'room1', enabled: false });

      expect(gateway['emitError']).toHaveBeenCalledWith(organizerClient, SocketErrorCode.INVALID_DATA, Messages.DropInDropOutLocked);
      expect(game.isDropInDropOut).toBe(true);
    });

    it('should report an unknown game', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(undefined);
      gateway.handleSetDropInDropOut(organizerClient, { roomId: 'nope', enabled: true });
      expect(gateway['emitError']).toHaveBeenCalledWith(organizerClient, SocketErrorCode.GAME_NOT_FOUND, Messages.GameNotFound);
    });

    it('should send the current option with the players list', async () => {
      game.isDropInDropOut = true;
      await gateway.handleGetPlayers(mockClient, 'room1');
      expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(mockClient, WaitingRoomEvents.DropInDropOutUpdated, true);
    });
  });
  describe('entry check before character selection', () => {
    const room = { roomId: 'blocked-room', players: [], isLocked: false, maxPlayers: 4 } as unknown as Game;
    const entrant = () => ({ id: 'entrant', data: { userId: 'viewer' }, rooms: new Set<string>(), emit: jest.fn() }) as unknown as Socket;

    beforeEach(() => {
      mockRoomsService.findGameByRoomId.mockReturnValue(room);
      const blocks = { pairs: jest.fn().mockResolvedValue([{ id: 'block', blockerId: 'viewer', blockedId: 'participant' }]) };
      const statistics = { currentParticipantUserIds: () => ['participant'] };
      const access = new GameAccessService(
        mockRoomsService as unknown as RoomsService,
        { areFriends: jest.fn() } as unknown as FriendshipsService,
        blocks as unknown as BlocksService,
        statistics as unknown as UserStatisticsService,
      );
      Object.assign(gateway, { gameAccessService: access });
    });

    it('warns before approving character selection, without joining a room or charging', async () => {
      const client = entrant();
      await gateway.handleCheckGameEntry(client, { roomId: room.roomId });
      expect(client.emit).toHaveBeenCalledWith('blockedUsersWarning', expect.objectContaining({ event: WaitingRoomEvents.CheckGameEntry }));
      expect(client.emit).not.toHaveBeenCalledWith(WaitingRoomEvents.GameEntryChecked, expect.anything());
      expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
      expect(mockEntryFeeService.debit).not.toHaveBeenCalled();
    });

    it('allows selection after consent and subsequently completes Save without another warning', async () => {
      const client = entrant();
      await gateway.handleCheckGameEntry(client, { roomId: room.roomId });
      const warning = (client.emit as jest.Mock).mock.calls[0][1];
      await gateway.handleCheckGameEntry(client, warning.data);
      expect(client.emit).toHaveBeenCalledWith(WaitingRoomEvents.GameEntryChecked, { roomId: room.roomId });
      (client.emit as jest.Mock).mockClear();
      mockCharacterFormService.joinGame.mockReturnValue({ updatedGame: room });
      await gateway.handleJoinGame(client, { roomId: room.roomId, player: { playerId: 'player' } as Player });
      expect(mockSocketManager.emitToSocket).toHaveBeenCalledWith(client, WaitingRoomEvents.JoinedGame, room);
      expect(client.emit).not.toHaveBeenCalledWith('blockedUsersWarning', expect.anything());
    });

    it('requires a fresh warning when the user chooses the same game again', async () => {
      const client = entrant();
      await gateway.handleCheckGameEntry(client, { roomId: room.roomId });
      const warning = (client.emit as jest.Mock).mock.calls[0][1];
      await gateway.handleCheckGameEntry(client, warning.data);
      (client.emit as jest.Mock).mockClear();
      await gateway.handleCheckGameEntry(client, { roomId: room.roomId });
      expect(client.emit).toHaveBeenCalledWith('blockedUsersWarning', expect.anything());
      expect(client.emit).not.toHaveBeenCalledWith(WaitingRoomEvents.GameEntryChecked, expect.anything());
    });

    it('declining preflight leaves the user outside and does not approve selection', async () => {
      const client = entrant();
      await gateway.handleCheckGameEntry(client, { roomId: room.roomId });
      gateway.handleBlockedEntryCancelled(client, { roomId: room.roomId });
      expect(gateway['emitError']).toHaveBeenCalledWith(client, SocketErrorCode.ENTRY_CANCELLED, 'join.entryCancelled');
      expect(client.emit).not.toHaveBeenCalledWith(WaitingRoomEvents.GameEntryChecked, expect.anything());
      expect(mockSocketManager.joinRoom).not.toHaveBeenCalled();
    });
  });

});
