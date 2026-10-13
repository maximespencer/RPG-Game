import { TestBed } from '@angular/core/testing';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { ObjectType } from '@common/enums/object-type.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameTile } from '@common/interfaces/game-tile.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { ActionService } from './action.service';

describe('ActionService', () => {
  let service: ActionService;
  let actionSocket: jasmine.SpyObj<ActionSocketService>;

  beforeEach(() => {
    actionSocket = jasmine.createSpyObj('ActionSocketService', ['sendInteraction']);

    TestBed.configureTestingModule({
      providers: [
        { provide: ActionSocketService, useValue: actionSocket },
      ],
    });
    service = TestBed.inject(ActionService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should delegate every interaction intent to the authoritative server', () => {
    const targetPosition = { x: 3, y: 4 };
    const handled = service.hasHandledActionRequest({
      roomId: 'room-1',
      tile: { position: targetPosition } as GameTile,
    } as ActionRequestContext);

    expect(handled).toBeTrue();
    expect(service.isWaitingForResponse).toBeTrue();
    expect(actionSocket.sendInteraction).toHaveBeenCalledOnceWith('room-1', targetPosition);
  });

  it('should prepare a sanctuary only from the server response', () => {
    service.isWaitingForResponse = true;
    service.prepareSanctuary({
      targetPosition: { x: 2, y: 1 },
      sanctuaryType: ObjectType.HealingSanctuary,
      sanctuaryId: 'sanctuary-1',
    });

    expect(service.isWaitingForResponse).toBeFalse();
    expect(service.isSanctuaryAction).toBeTrue();
    expect(service.sanctuaryPosition).toEqual({ x: 2, y: 1 });
    expect(service.sanctuaryType).toBe(ObjectType.HealingSanctuary);
    expect(service.sanctuaryId).toBe('sanctuary-1');
  });

  it('should reset pending interaction state', () => {
    service.isWaitingForResponse = true;
    service.isSanctuaryAction = true;
    service.isFlagTransferAttempt = true;
    service.sanctuaryId = 'sanctuary-1';
    service.sanctuaryPosition = { x: 1, y: 1 };

    service.reset();

    expect(service.isWaitingForResponse).toBeFalse();
    expect(service.isSanctuaryAction).toBeFalse();
    expect(service.isFlagTransferAttempt).toBeFalse();
    expect(service.sanctuaryId).toBe('');
    expect(service.sanctuaryPosition).toBeNull();
  });

  it('should detect that the player already used the same sanctuary type', () => {
    const player = structuredClone(mockPlayers[0]);
    const board = makeGameBoard(BoardSize.Small, TileType.Sky);
    board.tiles[0].items.push({ type: ObjectType.FightSanctuary, sanctuaryId: 'sanctuary-1' });
    const states = { ['sanctuary-1']: { active: true, activeRounds: 1, player } };

    expect(service.hasUsedSameTypeSanctuary(states, player, board, ObjectType.FightSanctuary)).toBeTrue();
    expect(service.hasUsedSameTypeSanctuary(states, player, board, ObjectType.HealingSanctuary)).toBeFalse();
  });

  it('should mirror the authoritative interaction state', () => {
    service.beginInteractionStateRequest();
    expect(service.hasAvailableInteraction()).toBeTrue();

    service.setInteractionState([]);
    expect(service.hasAvailableInteraction()).toBeFalse();

    service.setInteractionState([{ x: 1, y: 2 }]);
    expect(service.hasAvailableInteraction()).toBeTrue();
  });
});
