import { GameStatsEvents } from '@app/enums/game-stats-events.enum';
import { ActionService } from '@app/services/action/action.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameService } from '@app/services/game/game.service';
import { InteractionService } from '@app/services/interaction/interaction.service';
import { RoomsService } from '@app/services/rooms/rooms.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { AttributeEnum } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { SanctuaryMode } from '@common/enums/sanctuary-mode';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { WaitingRoomEvents } from '@common/enums/socket-events/waiting-room-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Character } from '@common/interfaces/character.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { Server, Socket } from 'socket.io';
import { ActionGateway } from './action.gateway';

describe('ActionGateway', () => {
  let gateway: ActionGateway;
  let mockActionService: jest.Mocked<ActionService>;
  let mockRoomsService: jest.Mocked<RoomsService>;
  let mockGameService: jest.Mocked<GameService>;
  let mockServer: jest.Mocked<Server>;
  let mockFlagTransferService: jest.Mocked<FlagTransferService>;

  beforeEach(async () => {
    mockActionService = {
      toggleDoor: jest.fn(),
      buildFlagRequestMessage: jest.fn(),
      applyFlagTransfer: jest.fn(),
      useSanctuary: jest.fn(),

    } as unknown as jest.Mocked<ActionService>;

    mockRoomsService = {
      findGameByRoomId: jest.fn(),
      findPlayer: jest.fn((game, name) =>
        game.players.find(player => player.character.characterName === name)
      ),
    } as unknown as jest.Mocked<RoomsService>;
    mockServer = {
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
    } as unknown as jest.Mocked<Server>;

    mockActionService.applyFlagTransfer.mockImplementation((curr, target, isGiving) => {
      target.hasFlag = isGiving;
      curr.hasFlag = !isGiving;
    });
    const mockEventEmitter = {
      emit: jest.fn(),
    };


    mockFlagTransferService = {
      createRequest: jest.fn(), clearRequest: jest.fn(), getRequest: jest.fn(),
    } as unknown as jest.Mocked<FlagTransferService>;
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActionGateway,
        { provide: ActionService, useValue: mockActionService },
        { provide: RoomsService, useValue: mockRoomsService },
        {
          provide: FlagTransferService,
          useValue: mockFlagTransferService
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        }, { provide: GameService, useValue: mockGameService }
        , { provide: InteractionService, useValue: { resolve: jest.fn(), consume: jest.fn() } }
      ],
    }).compile();

    gateway = module.get<ActionGateway>(ActionGateway);
    gateway.server = mockServer;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  it('should preserve life points when using a combat sanctuary', () => {
    const lifePoints = 5;
    const currPlayer = {
      socketId: 'socket-A',
      nLifePoints: lifePoints,
      character: {
        characterName: 'Alice',
        bonusPlus2: AttributeEnum.Speed,
      },
    } as Player;
    const game = { roomId: 'room1', currPlayer } as Game;
    mockRoomsService.findGameByRoomId.mockReturnValue(game);

    gateway.handleSanctuaryRequest({
      roomId: 'room1',
      sanctuaryType: ObjectType.FightSanctuary,
      sanctuaryId: 'fight-1',
      mode: SanctuaryMode.Normal,
    });

    expect(currPlayer.nLifePoints).toBe(lifePoints);
    expect(mockActionService.useSanctuary).toHaveBeenCalled();
  });

  describe('handleToggleDoorRequest', () => {
    const mockPosition: Vec2 = { x: 1, y: 2 };
    const mockRoomId = 'room123';
    const mockTileType = TileType.ClosedDoor;
    const mockUpdatedBoard: GameBoard = { tiles: [] };
    const mockCurrPlayer: Partial<Player> = { character: { characterName: 'Player' } as Character };
    const mockGame: Game = {
      roomId: mockRoomId,
      board: mockUpdatedBoard,
      players: [],
      currPlayer: mockCurrPlayer as Player,
      mapId: 'map-id-test',
      maxPlayers: 2,
      isLocked: true,
      boardSize: BoardSize.Small,
      isDebug: false,
      gameMode: GameType.Classic
    };

    it('should do nothing if no game found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(undefined);

      gateway.handleToggleDoorRequest({ position: mockPosition, roomId: mockRoomId, tileType: mockTileType });

      expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith(mockRoomId);
      expect(mockActionService.toggleDoor).not.toHaveBeenCalled();
      expect(mockServer.to).not.toHaveBeenCalled();
    });

    it('should call actionService.toggleDoor and emit DoorToggled event when game found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
      mockActionService.toggleDoor.mockReturnValue(mockUpdatedBoard);
      const emitSpy = jest.spyOn(gateway['eventEmitter'], 'emit');

      gateway.handleToggleDoorRequest({ position: mockPosition, roomId: mockRoomId, tileType: mockTileType });

      expect(mockRoomsService.findGameByRoomId).toHaveBeenCalledWith(mockRoomId);
      expect(mockActionService.toggleDoor).toHaveBeenCalledWith(mockGame, mockPosition, mockTileType);
      expect(mockServer.to).toHaveBeenCalledWith(mockRoomId);
      expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.DoorToggled, { updatedBoard: mockUpdatedBoard });
      expect(emitSpy).toHaveBeenCalledWith(GameStatsEvents.DoorUsed, mockRoomId, mockPosition);
    });
  });

  describe('handleFlagTransferRequest', () => {

    let mockGame: Game;
    let currPlayer;
    let targetPlayer;

    beforeEach(() => {

      currPlayer = {
        character: { characterName: 'Alice' },
        socketId: 'socket-A',
        hasFlag: true,
        isVirtual: false,
        isFrozen: false,
      };

      targetPlayer = {
        character: { characterName: 'Bob' },
        socketId: 'socket-B',
        hasFlag: false,
        isVirtual: false,
        isFrozen: false,
      };

      mockGame = {
        roomId: 'room123',
        players: [currPlayer, targetPlayer],
      } as unknown as Game;

      mockRoomsService.getPlayersForAction = jest.fn().mockReturnValue({
        currPlayer,
        targetPlayer
      });
      mockFlagTransferService.getRequest.mockReturnValue({
        currPlayerName: 'Alice', targetPlayerName: 'Bob', isGiving: true
      });
    });

    it('should return if no game found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(undefined);

      gateway.handleFlagTransferRequest({
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob'
      });

      expect(mockServer.to).not.toHaveBeenCalled();

    });

    it('should return if players not found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
      mockRoomsService.getPlayersForAction.mockReturnValue({ currPlayer: null, targetPlayer: null });

      gateway.handleFlagTransferRequest({
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob'
      });

      expect(mockServer.to).not.toHaveBeenCalled();
    });

    it('should emit invalidFlagTransfer if neither player has the flag', () => {
      currPlayer.hasFlag = false;
      targetPlayer.hasFlag = false;
      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      gateway.handleFlagTransferRequest({
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob'
      });

      expect(mockServer.to).toHaveBeenCalledWith(currPlayer.socketId);
      expect(mockServer.emit).toHaveBeenCalledWith('invalidFlagTransfer');
    });

    it('should directly apply transfer if target is virtual', () => {
      targetPlayer.isVirtual = true;
      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);

      gateway.handleFlagTransferRequest({
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob'
      });

      expect(mockActionService.applyFlagTransfer).toHaveBeenCalled();
      expect(mockServer.to).toHaveBeenCalledWith(mockGame.roomId);
    });

    it('should create transfer request and freeze current player', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
      mockActionService.buildFlagRequestMessage.mockReturnValue('msg');

      gateway.handleFlagTransferRequest({
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob'
      });

      expect(currPlayer.isFrozen).toBe(true);
      expect(mockServer.to).toHaveBeenCalledWith(targetPlayer.socketId);
      expect(mockServer.emit).toHaveBeenCalledWith(ActionEvents.RequestedFlagTransfer, expect.any(Object));
    });
  });

  describe('handleFlagTransferResponse', () => {
    let mockGame: Game;
    let currPlayer;
    let targetPlayer;

    beforeEach(() => {

      currPlayer = {
        character: { characterName: 'Alice' },
        socketId: 'socket-A',
        hasFlag: true,
        isFrozen: true
      };

      targetPlayer = {
        character: { characterName: 'Bob' },
        socketId: 'socket-B',
        hasFlag: false
      };

      mockGame = {
        roomId: 'room123',
        players: [currPlayer, targetPlayer]
      } as unknown as Game;

      mockRoomsService.findGameByRoomId.mockReturnValue(mockGame);
      mockRoomsService.getPlayersForAction = jest.fn().mockReturnValue({
        currPlayer,
        targetPlayer
      });
      mockFlagTransferService.getRequest.mockReturnValue({
        currPlayerName: 'Alice', targetPlayerName: 'Bob', isGiving: true
      });
    });

    it('should return if no game is found', () => {
      mockRoomsService.findGameByRoomId.mockReturnValue(undefined);

      gateway.handleFlagTransferResponse({ id: 'socket-B' } as Socket, {
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob',
        isGiving: true,
        isAccepted: true
      });

      expect(mockActionService.applyFlagTransfer).not.toHaveBeenCalled();
    });

    it('should return if players not found', () => {
      mockRoomsService.getPlayersForAction.mockReturnValue({ currPlayer: null, targetPlayer: null });

      gateway.handleFlagTransferResponse({ id: 'socket-B' } as Socket, {
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob',
        isGiving: true,
        isAccepted: true
      });

      expect(mockActionService.applyFlagTransfer).not.toHaveBeenCalled();
    });

    it('should handle refused transfer', () => {
      gateway.handleFlagTransferResponse({ id: 'socket-B' } as Socket, {
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob',
        isGiving: true,
        isAccepted: false
      });

      expect(mockServer.to).toHaveBeenCalledWith(currPlayer.socketId);
      expect(mockServer.emit).toHaveBeenCalledWith(
        ActionEvents.RefuseFlagTransfer,
        expect.any(String)
      );
      expect(currPlayer.isFrozen).toBe(false);

    });

    it('should apply accepted transfer', () => {
      gateway.handleFlagTransferResponse({ id: 'socket-B' } as Socket, {
        roomId: 'room123',
        currPlayerName: 'Alice',
        targetPlayerName: 'Bob',
        isGiving: true,
        isAccepted: true
      });

      expect(mockActionService.applyFlagTransfer).toHaveBeenCalled();
      expect(currPlayer.isFrozen).toBe(false);

      expect(mockServer.to).toHaveBeenCalledWith('room123');
      expect(mockServer.emit).toHaveBeenCalledWith(
        WaitingRoomEvents.PlayersUpdated,
        mockGame.players
      );

    });
  });

});
