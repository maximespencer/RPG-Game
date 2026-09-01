import { TestBed } from '@angular/core/testing';
import { MAX_ACTIONS } from '@app/consts/actions-max.conts';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { AttributeService } from '@app/services/attributes/attribute.service';
import { AttributeEnum, BonusPlus2 } from '@common/enums/attribute.enum';
import { GameType } from '@common/enums/game-type.enum';
import { TurnStateService } from './turn-state.service';
import { SPACESHIP_BONUS } from '@app/consts/spaceship-bonus.consts';

describe('TurnStateService', () => {
  let service: TurnStateService;
  let mockAttributeService: jasmine.SpyObj<AttributeService>;

  beforeEach(() => {

    mockAttributeService = jasmine.createSpyObj('AttributeService', [
      'getSpeedAttribute',
    ]);

    TestBed.configureTestingModule({
      providers: [
        TurnStateService,
        { provide: AttributeService, useValue: mockAttributeService },
      ]
    });

    service = TestBed.inject(TurnStateService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getters', () => {
    it('should return nMaxMovesValue', () => {
      const maxMoves = 6;
      service['nMaxMovesValue'] = maxMoves;
      expect(service.nMaxMoves).toBe(maxMoves);
    });
  });

  describe('startMyTurn', () => {

    const maxMoves = 6;
    const maxActions = 1;

    beforeEach(() => {
      service['nMaxMovesValue'] = maxMoves;
      service['nMaxActionsValue'] = maxActions;
    });

    it('should set nMovesRemaining to nMaxMoves', () => {
      service.startMyTurn(false);
      expect(service.nMovesRemaining).toBe(maxMoves);
    });

    it('should set isActionMode to false', () => {
      service.isActionMode = true;
      service.startMyTurn(false);
      expect(service.isActionMode).toBe(false);
    });

    it('should set nActionsRemaining to nMaxActionsValue', () => {
      service.startMyTurn(false);
      expect(service.nActionsRemaining).toBe(maxActions);
    });

    it('should set isMyTurn to true', () => {
      service.isMyTurn = false;
      service.startMyTurn(false);
      expect(service.isMyTurn).toBeTrue();
    });

    it('should set spaceshipBonusMoves when starting turn on spaceship', () => {
      service.startMyTurn(true);
      expect(service.spaceshipBonusMoves).toBe(SPACESHIP_BONUS);
    });
  });

  describe('endTurn', () => {
    it('should reset all turn related properties and send turnEnded event', (done) => {
      let emitted = false;
      service.turnEnded$.subscribe(() => {
        emitted = true;
        done();
      });

      service.isMyTurn = true;
      service.nMovesRemaining = 5;
      service.isActionMode = true;
      service.nActionsRemaining = 2;

      service.endTurn();

      expect(service.isMyTurn).toBe(false);
      expect(service.nMovesRemaining).toBe(0);
      expect(service.isActionMode).toBe(false);
      expect(service.nActionsRemaining).toBe(0);
      expect(emitted).toBeTrue();
    });
  });

  describe('decreaseActionsRemaining', () => {
    it('should decrease actions by 1', () => {
      const nActions = 3;
      service.nActionsRemaining = nActions;
      service.decreaseActionsRemaining();
      expect(service.nActionsRemaining).toBe(nActions - 1);
    });

    it('should not decrease actions farther than 0', () => {
      const nActions = 0;
      service.nActionsRemaining = 0;
      service.decreaseActionsRemaining();
      expect(service.nActionsRemaining).toBe(nActions);
    });
  });

  describe('increaseActionsRemaining', () => {
    it('should increase actions by 1', () => {
      const maxActions = 4;
      const nActions = 2;
      service['nMaxActionsValue'] = maxActions;
      service.nActionsRemaining = 2;
      service.increaseActionsRemaining();
      expect(service.nActionsRemaining).toBe(nActions + 1);
    });

    it('should not increase more than nMaxActions', () => {
      const maxActions = 1;
      service['nMaxActionsValue'] = maxActions;
      service.nActionsRemaining = maxActions;
      service.increaseActionsRemaining();
      expect(service.nActionsRemaining).toBe(maxActions);
    });
  });

  describe('nMoves setter', () => {
    it('should set nMovesRemaining', () => {
      const nMoves = 5;
      service.nMoves = nMoves;
      expect(service.nMovesRemaining).toBe(nMoves);
    });

    it('should set nMovesRemaining to 0', () => {
      service.nMoves = 0;
      expect(service.nMovesRemaining).toBe(0);
    });

    it('should not set nMovesRemaining when value is negative', () => {
      const nMoves = -1;
      service.nMovesRemaining = 0;
      service.nMoves = nMoves;
      expect(service.nMovesRemaining).toBe(0);
    });
  });

  describe('setMaxMoves', () => {
    it('should set nMaxMoves with bonus', () => {
      const nMoves = 4;
      const bonus: BonusPlus2 = AttributeEnum.Life;
      mockAttributeService.getSpeedAttribute.and.returnValue(nMoves);

      service.setMaxMoves(bonus);

      expect(mockAttributeService.getSpeedAttribute).toHaveBeenCalledWith(bonus);
      expect(service.nMaxMoves).toBe(nMoves);
    });
  });

  describe('setMaxActions', () => {
    it('should set nMaxActionsValue based on game type', () => {
      service.setMaxActions(GameType.Classic);
      expect(service['nMaxActionsValue']).toBe(MAX_ACTIONS[GameType.Classic]);
    });
  });

  describe('setTurnPhase', () => {
    it('should set turnPhase', () => {
      service.setTurnPhase(TurnPhase.Turn);
      expect(service.turnPhase).toBe(TurnPhase.Turn);
    });
  });

  describe('setActionMode', () => {
    it('should set isActionMode to true', () => {
      service.setActionMode(true);
      expect(service.isActionMode).toBe(true);
    });

    it('should set isActionMode to false', () => {
      service.isActionMode = true;
      service.setActionMode(false);
      expect(service.isActionMode).toBe(false);
    });
  });

  describe('setIsMyTurn', () => {
    it('should set isMyTurn to true', () => {
      service.setIsMyTurn(true);
      expect(service.isMyTurn).toBe(true);
    });

    it('should set isMyTurn to false', () => {
      service.isMyTurn = true;
      service.setIsMyTurn(false);
      expect(service.isMyTurn).toBe(false);
    });
  });
});
