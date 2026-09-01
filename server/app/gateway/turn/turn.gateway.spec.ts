import { TimerService } from '@app/services/timer/timer.service';
import { TurnEvents } from '@common/enums/socket-events/turn-events.enum';
import { Test, TestingModule } from '@nestjs/testing';
import { Server } from 'socket.io';
import { TurnGateway } from './turn.gateway';

describe('TurnGateway', () => {
  let gateway: TurnGateway;
  let mockTimerService: Partial<TimerService>;
  let mockServer: Partial<Server>;

  beforeEach(async () => {
    mockTimerService = {
      startTimer: jest.fn(),
      onTick: jest.fn(),
    };

    mockServer = {
      to: jest.fn().mockReturnThis(),
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TurnGateway,
        { provide: TimerService, useValue: mockTimerService },
      ],
    }).compile();

    gateway = module.get<TurnGateway>(TurnGateway);
    gateway.server = mockServer as Server;
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  describe('afterInit', () => {
    it('should override TimerService.startTimer and emit TimerTick on tick', () => {
      const mockOriginalStartTimer = mockTimerService.startTimer;

      gateway.afterInit();

      expect(mockTimerService.startTimer).not.toBe(mockOriginalStartTimer);

      const mockRoomId = 'room1';
      const mockDuration = 3;
      const mockOnEnd = jest.fn();

      (mockTimerService.startTimer as jest.Mock)(mockRoomId, mockDuration, mockOnEnd);

      expect(mockTimerService.onTick).toHaveBeenCalledWith(
        mockRoomId,
        expect.any(Function)
      );

      const mockTickCallback = (mockTimerService.onTick as jest.Mock).mock.calls[0][1];
      mockTickCallback(2);

      expect(mockServer.to).toHaveBeenCalledWith(mockRoomId);
      expect(mockServer.emit).toHaveBeenCalledWith(TurnEvents.TimerTick, { remaining: 2 });
    });
  });
});
