import { RoomsService } from '@app/services/rooms/rooms.service';
import { TimerService } from '@app/services/timer/timer.service';
import { mockGameMultiPlayer, mockGameSinglePlayer } from '@app/test-utils/game-mocks.test-utils';
import { TRANSITION_TIME, TURN_DURATION } from '@common/constants/time.consts';
import { mockPlayers } from '@common/mocks/player-mocks';
import { Test, TestingModule } from '@nestjs/testing';
import { TurnService } from './turn.service';

describe('TurnService', () => {
  let service: TurnService;
  let mockTimerService: TimerService;
  let mockRoomsService: RoomsService;

  const mockTimer = {
    startTimer: jest.fn() as unknown as jest.Mock<void, [string, number, () => void]>,
    stopTimer: jest.fn() as unknown as jest.Mock<void, [string]>,
    getRemainingTime: jest.fn() as unknown as jest.Mock<number, [string]>,
  };

  const mockRooms = {
    findGameByRoomId: jest.fn() as unknown as jest.Mock<unknown, [string]>,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TurnService,
        { provide: TimerService, useValue: mockTimer },
        { provide: RoomsService, useValue: mockRooms },
      ],
    }).compile();

    service = module.get<TurnService>(TurnService);
    mockTimerService = module.get<TimerService>(TimerService);
    mockRoomsService = module.get<RoomsService>(RoomsService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('startPlayerTurn', () => {
    it('should stop the timer and start transition timer', () => {
      const mockRoomId = 'room1';
      const mockGame = mockGameMultiPlayer();
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const mockOnTransitionEnd = jest.fn();
      const mockOnTurnEnd = jest.fn();

      service.startPlayerTurn(mockRoomId, mockOnTransitionEnd, mockOnTurnEnd);

      expect(mockTimerService.stopTimer).toHaveBeenCalledWith(mockRoomId);
      expect(mockTimerService.startTimer).toHaveBeenCalledWith(
        mockRoomId,
        TRANSITION_TIME,
        expect.any(Function)
      );

      const mockTransitionCallback = (mockTimerService.startTimer as jest.Mock).mock.calls[0][2];
      service['startTurnPhase'] = jest.fn();
      mockTransitionCallback();
      expect(mockOnTransitionEnd).toHaveBeenCalled();
      expect(service['startTurnPhase']).toHaveBeenCalledWith(mockRoomId, mockOnTurnEnd);
    });

    it('should return null if game not found', () => {
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(null);
      const result = service.startPlayerTurn('room1', jest.fn(), jest.fn());
      expect(result).toBeNull();
    });
  });

  describe('startTurnPhase', () => {
    it('should stop timer and start turn timer', () => {
      const mockRoomId = 'room1';
      const mockGame = mockGameSinglePlayer();
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const mockOnTurnEnd = jest.fn();
      service['startTurnPhase'](mockRoomId, mockOnTurnEnd);

      expect(mockTimerService.stopTimer).toHaveBeenCalledWith(mockRoomId);
      expect(mockTimerService.startTimer).toHaveBeenCalledWith(
        mockRoomId,
        TURN_DURATION,
        expect.any(Function)
      );

      const turnCallback = (mockTimerService.startTimer as jest.Mock).mock.calls[0][2];
      turnCallback();
      expect(mockOnTurnEnd).toHaveBeenCalled();
    });

    it('should do nothing if game not found', () => {
      const mockRoomId = 'room1';
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(null);

      const mockOnTurnEnd = jest.fn();
      service['startTurnPhase'](mockRoomId, mockOnTurnEnd);

      expect(mockTimerService.stopTimer).not.toHaveBeenCalled();
      expect(mockTimerService.startTimer).not.toHaveBeenCalled();
      expect(mockOnTurnEnd).not.toHaveBeenCalled();
    });
  });

  describe('nextTurn', () => {
    it('should rotate to next player', () => {
      const mockGame = mockGameMultiPlayer();
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const next = service.nextTurn('room1');
      expect(next).toBe(mockPlayers[1]);
      expect(mockGame.currPlayer).toBe(mockPlayers[1]);

      const next2 = service.nextTurn('room1');
      expect(next2).toBe(mockPlayers[2]);
      expect(mockGame.currPlayer).toBe(mockPlayers[2]);
    });

    it('should return first player in players if currPlayer is null', () => {
      const mockGame = mockGameMultiPlayer();
      mockGame.currPlayer = null;
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const next = service.nextTurn('room1');
      expect(next).toBe(mockGame.players[0]);
    });

    it('should return null if game not found', () => {
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(null);
      expect(service.nextTurn('room1')).toBeNull();
    });
  });

   it('should return null if game has no players', () => {
      const mockGame = { players: [], currPlayer: null };
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const result = service.nextTurn('room1');
      expect(result).toBeNull();
      expect(mockGame.currPlayer).toBeNull();
    });

    it('should return first active player if currPlayer not in active list', () => {
      const inactivePlayers = [
        { playerId: '1', isActive: false },
        { playerId: '2', isActive: true },
      ];
      const mockGame = { players: inactivePlayers, currPlayer: inactivePlayers[0] };
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const result = service.nextTurn('room1');
      expect(result).toBe(inactivePlayers[1]);
      expect(mockGame.currPlayer).toBe(inactivePlayers[1]);
    });

    it('should return null if no active players', () => {
      const players = [
        { playerId: '1', isActive: false },
        { playerId: '2', isActive: false },
      ];
      const mockGame = { players, currPlayer: players[0] };
      mockRoomsService.findGameByRoomId = jest.fn().mockReturnValue(mockGame);

      const result = service.nextTurn('room1');
      expect(result).toBeNull();
      expect(mockGame.currPlayer).toBeNull();
    });

});
