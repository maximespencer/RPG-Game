import { TestBed } from '@angular/core/testing';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { MovementSocketService } from './movement-socket.service';
import { MoveType } from '@common/enums/move-type.enum';
import { MovementEvents } from '@common/enums/socket-events/movement-events.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { of } from 'rxjs';

describe('MovementSocketService', () => {
  let service: MovementSocketService;
  let socketClientServiceSpy: jasmine.SpyObj<SocketClientService>;

  beforeEach(() => {
    const spy = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);

    TestBed.configureTestingModule({
      providers: [
        MovementSocketService,
        { provide: SocketClientService, useValue: spy }
      ]
    });

    service = TestBed.inject(MovementSocketService);
    socketClientServiceSpy = TestBed.inject(SocketClientService) as jasmine.SpyObj<SocketClientService>;
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call socketClientService.send with correct parameters when sendMoveRequest is called', () => {
    const roomId = 'room123';
    const newPosition: Vec2 = { x: 10, y: 5 };
    const moveType: MoveType = MoveType.ArrowMove;

    service.sendMoveRequest(roomId, newPosition, moveType);

    expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
      MovementEvents.PlayerMoved,
      { roomId, newPosition, moveType },
    );
  });

  it('should return observable from socketClientService.onObservable when onMovePlayer is called', (done) => {
    const fakeData = {
      board: {} as GameBoard,
      newPosition: { x: 1, y: 2 } as Vec2,
      moveType: MoveType.Teleportation,
    };
    socketClientServiceSpy.onObservable.and.returnValue(of(fakeData));

    service.onMovePlayer().subscribe((result) => {
      expect(result).toEqual(fakeData);
      expect(socketClientServiceSpy.onObservable)
        .toHaveBeenCalledWith(MovementEvents.CurrPlayerMoved);
      done();
    });
  });


  it('should return observable from socketClientService.onObservable when onTakeFlag is called', (done) => {
    socketClientServiceSpy.onObservable.and.returnValue(of(''));
    service.onTakeFlag().subscribe(() => {
      expect(socketClientServiceSpy.onObservable)
        .toHaveBeenCalledWith('takeFlag');
      done();
    });
  });
});