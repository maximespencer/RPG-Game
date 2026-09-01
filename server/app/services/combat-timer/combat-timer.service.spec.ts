import { CombatTimerService } from '@app/services/combat-timer/combat-timer.service';
import { Test, TestingModule } from '@nestjs/testing';

describe('CombatTimerService', () => {
  let service: CombatTimerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CombatTimerService],
    }).compile();

    service = module.get<CombatTimerService>(CombatTimerService);
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    service['combatTimers'].forEach((_, combatRoomId) => service.stopCombatTimer(combatRoomId));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('startCombatTimer', () => {
    it('should start a combat timer and call onEnd when finished', () => {
      const mockCombatRoomId = 'combatRoom1';
      const mockDuration = 3;
      const mockOnEnd = jest.fn();

      service.startCombatTimer(mockCombatRoomId, mockDuration, mockOnEnd);
      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockOnEnd).toHaveBeenCalledTimes(1);
  
    });

    it('should call tick callback immediately and on each tick', () => {
      const mockCombatRoomId = 'combatRoom2';
      const mockDuration = 2;
      const mockOnEnd = jest.fn();
      const mockTickCb = jest.fn();

      service.onCombatTick(mockCombatRoomId, mockTickCb);
      service.startCombatTimer(mockCombatRoomId, mockDuration, mockOnEnd);

      expect(mockTickCb).toHaveBeenCalledWith(mockDuration);

      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockTickCb).toHaveBeenCalledWith(1);
      expect(mockTickCb).toHaveBeenCalledWith(0);
      expect(mockOnEnd).toHaveBeenCalledTimes(1);
    });

    it('should stop previous combat timer if already running', () => {
      const mockCombatRoomId = 'combatRoom3';
      const mockDuration = 2;
      const mockOnEnd1 = jest.fn();
      const mockOnEnd2 = jest.fn();

      service.startCombatTimer(mockCombatRoomId, mockDuration, mockOnEnd1);
      const mockTimer1 = service['combatTimers'].get(mockCombatRoomId);

      service.startCombatTimer(mockCombatRoomId, mockDuration, mockOnEnd2);
      const mockTimer2 = service['combatTimers'].get(mockCombatRoomId);

      expect(mockTimer1).not.toBe(mockTimer2);

      for (let i = 0; i <= mockDuration; i++) {
        jest.runOnlyPendingTimers();
      }

      expect(mockOnEnd1).not.toHaveBeenCalled();
      expect(mockOnEnd2).toHaveBeenCalledTimes(1);
    });
  });

  describe('stopCombatTimer', () => {
    it('should stop and remove the combat timer', () => {
      const mockCombatRoomId = 'combatRoom4';
      const mockDuration = 2;
      const mockOnEnd = jest.fn();

      service.startCombatTimer(mockCombatRoomId, mockDuration, mockOnEnd);

      service.stopCombatTimer(mockCombatRoomId);

      jest.runOnlyPendingTimers();
      expect(mockOnEnd).not.toHaveBeenCalled();
    });

    it('should handle stopping non-existent timer gracefully', () => {
      expect(() => service.stopCombatTimer('mockNoTimer')).not.toThrow();
    });
  });

  describe('onCombatTick', () => {
    it('should replace existing combat tick callback', () => {
      const mockCombatRoomId = 'combatRoom6';
      const mockTick1 = jest.fn();
      const mockTick2 = jest.fn();

      service.onCombatTick(mockCombatRoomId, mockTick1);
      service.onCombatTick(mockCombatRoomId, mockTick2);

      service.startCombatTimer(mockCombatRoomId, 1, jest.fn());
      jest.runOnlyPendingTimers();

      expect(mockTick1).not.toHaveBeenCalled();
      expect(mockTick2).toHaveBeenCalled();
    });
  });
});
