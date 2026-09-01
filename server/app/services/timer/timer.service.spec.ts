import { TimerService } from '@app/services/timer/timer.service';
import { Test, TestingModule } from '@nestjs/testing';

describe('TimerService', () => {
  let service: TimerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [TimerService],
    }).compile();

    service = module.get<TimerService>(TimerService);
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    service['timers'].forEach((_, roomId) => service.stopTimer(roomId));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('startTimer', () => {
    it('should start a timer and call onEnd when finished', () => {
      const mockRoomId = 'room1';
      const mockDuration = 3;
      const mockOnEnd = jest.fn();

      service.startTimer(mockRoomId, mockDuration, mockOnEnd);


      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockOnEnd).toHaveBeenCalledTimes(1);
    });

    it('should call tick callback immediately and on each tick', () => {
      const mockRoomId = 'room2';
      const mockDuration = 2;
      const mockOnEnd = jest.fn();
      const mockTickCb = jest.fn();

      service.onTick(mockRoomId, mockTickCb);
      service.startTimer(mockRoomId, mockDuration, mockOnEnd);

      expect(mockTickCb).toHaveBeenCalledWith(mockDuration);

      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockTickCb).toHaveBeenCalledWith(1);
      expect(mockTickCb).toHaveBeenCalledWith(0);
      expect(mockOnEnd).toHaveBeenCalledTimes(1);
    });

    it('should stop previous timer if already running', () => {
      const mockRoomId = 'room3';
      const mockDuration = 2;
      const mockOnEnd1 = jest.fn();
      const mockOnEnd2 = jest.fn();

      service.startTimer(mockRoomId, mockDuration, mockOnEnd1);
      const mockTimer1 = service['timers'].get(mockRoomId);

      service.startTimer(mockRoomId, mockDuration, mockOnEnd2);
      const mockTimer2 = service['timers'].get(mockRoomId);

      expect(mockTimer1).not.toBe(mockTimer2);

      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockOnEnd1).not.toHaveBeenCalled();
      expect(mockOnEnd2).toHaveBeenCalledTimes(1);
    });

    it('should skip tick if timer is paused', () => {
      const mockRoomId = 'roomPaused';
      const mockDuration = 2;
      const mockOnEnd = jest.fn();
      const mockTickCb = jest.fn();

      service.onTick(mockRoomId, mockTickCb);
      service.startTimer(mockRoomId, mockDuration, mockOnEnd);

      service.pauseTimer(mockRoomId);

      jest.runOnlyPendingTimers();

      expect(mockTickCb).toHaveBeenCalledTimes(1);
      expect(mockOnEnd).not.toHaveBeenCalled();

      service.resumeTimer(mockRoomId);
      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }
      expect(mockOnEnd).toHaveBeenCalledTimes(1);
    });
  });

  describe('pauseTimer', () => {
    it('should do nothing if timer does not exist', () => {
      expect(() => service.pauseTimer('mockNoTimer')).not.toThrow();
    });

    it('should pause existing timer', () => {
      const mockRoomId = 'roomPause';
      const mockOnEnd = jest.fn();
      service.startTimer(mockRoomId, 2, mockOnEnd);

      service.pauseTimer(mockRoomId);
      expect(service['timers'].get(mockRoomId)?.isPaused).toBe(true);
    });
  });

  describe('resumeTimer', () => {
    it('should do nothing if timer does not exist', () => {
      expect(() => service.resumeTimer('mockNoTimer')).not.toThrow();
    });

    it('should resume existing timer', () => {
      const mockRoomId = 'roomResume';
      const mockOnEnd = jest.fn();
      service.startTimer(mockRoomId, 2, mockOnEnd);
      service.pauseTimer(mockRoomId);

      service.resumeTimer(mockRoomId);
      expect(service['timers'].get(mockRoomId)?.isPaused).toBe(false);
    });
  });

  describe('stopTimer', () => {
    it('should stop and remove the timer', () => {
      const mockRoomId = 'room5';
      const mockDuration = 2;
      const mockOnEnd = jest.fn();

      service.startTimer(mockRoomId, mockDuration, mockOnEnd);

      service.stopTimer(mockRoomId);

      jest.runOnlyPendingTimers();
      expect(mockOnEnd).not.toHaveBeenCalled();
    });

    it('should handle stopping non-existent timer gracefully', () => {
      expect(() => service.stopTimer('mockNoTimer')).not.toThrow();
    });
  });

  describe('onTick', () => {
    it('should replace existing tick callback', () => {
      const mockRoomId = 'room8';
      const mockTick1 = jest.fn();
      const mockTick2 = jest.fn();

      service.onTick(mockRoomId, mockTick1);
      service.onTick(mockRoomId, mockTick2);

      service.startTimer(mockRoomId, 1, jest.fn());
      jest.runOnlyPendingTimers();

      expect(mockTick1).not.toHaveBeenCalled();
      expect(mockTick2).toHaveBeenCalled();
    });
  });
});
