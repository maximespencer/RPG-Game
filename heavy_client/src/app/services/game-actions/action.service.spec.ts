import { TestBed } from '@angular/core/testing';
import { ActionRequestContext } from '@app/interfaces/action-request-context';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { GameTile } from '@common/interfaces/game-tile.interface';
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

  it('should reset pending interaction state', () => {
    service.isWaitingForResponse = true;
    service.isFlagTransferAttempt = true;

    service.reset();

    expect(service.isWaitingForResponse).toBeFalse();
    expect(service.isFlagTransferAttempt).toBeFalse();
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
