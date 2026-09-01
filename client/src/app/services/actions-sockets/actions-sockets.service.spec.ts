import { TestBed } from '@angular/core/testing';
import { ActionSocketService } from './actions-sockets.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { ObjectType } from '@common/enums/object-type.enum';
import { ActionEvents } from '@common/enums/socket-events/action-events.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { Vec2 } from '@common/interfaces/vec2';
import { of } from 'rxjs';
import { MoveType } from '@common/enums/move-type.enum';

describe('ActionSocketService', () => {
  let service: ActionSocketService;
  let socketClientServiceSpy: jasmine.SpyObj<SocketClientService>;

  beforeEach(() => {
    socketClientServiceSpy = jasmine.createSpyObj('SocketClientService', ['send', 'onObservable']);

    TestBed.configureTestingModule({
      providers: [
        ActionSocketService,
        { provide: SocketClientService, useValue: socketClientServiceSpy }
      ]
    });

    service = TestBed.inject(ActionSocketService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('sendSanctuaryAction', () => {
    it('should send SanctuaryAction event with correct data', () => {
      const mockRoomId = 'room999';
      const mockSanctuaryType = ObjectType.HealingSanctuary;
      const mockAction = 'double';
      const mockSanctuaryId = 'jskdjs';

      service.sendSanctuaryAction(
        mockRoomId,
        mockSanctuaryType,
        mockSanctuaryId,
        mockAction
      );

      expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
        ActionEvents.SanctuaryAction,
        {
          roomId: mockRoomId,
          sanctuaryType: mockSanctuaryType,
          sanctuaryId: mockSanctuaryId,
          mode: mockAction
        }
      );
    });
  });

  describe('onSanctuaryAction', () => {
    it('should call onObservable with correct event and return observable', () => {
      const mockPlayer: Player = {
        character: {
          characterName: 'Mage',
          avatarSelected: null,
          bonusPlus2: undefined,
          diceBonus: undefined,
        },
        isOrganizer: false,
        isActive: true,
        socketId: 's-123',
        playerId: 'p-123',
        nWins: 1,
        nLifePoints: 5,
        position: { x: 1, y: 2 }
      };

      const mockObservable = of({ currPlayer: mockPlayer });
      socketClientServiceSpy.onObservable.and.returnValue(mockObservable);

      const result$ = service.onSanctuaryAction();

      expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(
        ActionEvents.AcceptSanctuaryAction
      );

      result$.subscribe(value => {
        expect(value).toEqual({ currPlayer: mockPlayer });
      });
    });
  });

  describe('sendToggleDoor', () => {
    it('should send ToggleDoor event with correct data', () => {
      const mockPosition: Vec2 = { x: 1, y: 2 };
      const mockRoomId = 'room123';
      const mockTileType = TileType.ClosedDoor;

      service.sendToggleDoor(mockPosition, mockRoomId, mockTileType);

      expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
        ActionEvents.ToggleDoor,
        { position: mockPosition, roomId: mockRoomId, tileType: mockTileType }
      );
    });
  });

  describe('onToggleDoor', () => {
    it('should call onObservable with correct event and return observable', () => {
      const mockBoard: GameBoard = { tiles: [] };
      const mockObservable = of({ updatedBoard: mockBoard });
      socketClientServiceSpy.onObservable.and.returnValue(mockObservable);

      const result$ = service.onToggleDoor();

      expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(ActionEvents.DoorToggled);

      result$.subscribe(value => {
        expect(value).toEqual({ updatedBoard: mockBoard });
      });
    });
  });

  it('should send FlagTransferRequest event with correct data', () => {
    const mockTargetPlayer = 'player1';
    const mockRoomId = 'room123';
    const mockCurrentPlayer = 'player2';

    service.sendFlagTransferRequest(mockRoomId, mockCurrentPlayer, mockTargetPlayer);

    expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
      ActionEvents.RequestFlagTransfer,
      { roomId: mockRoomId, currPlayerName: mockCurrentPlayer, targetPlayerName: mockTargetPlayer }
    );
  });

  it('should send FlagTransferResponse event with correct data', () => {
    const mockTargetPlayer = 'player1';
    const mockRoomId = 'room123';
    const mockCurrentPlayer = 'player2';


    service.sendFlagTransferResponse(mockRoomId, true, mockCurrentPlayer, mockTargetPlayer, true);

    expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
      ActionEvents.RespondFlagTransfer,
      { roomId: mockRoomId, isGiving: true, currPlayerName: mockCurrentPlayer, targetPlayerName: mockTargetPlayer, isAccepted: true }
    );
  });

  it('should call onObservable with onInvalidFlagTransfer', () => {
    service.onInvalidFlagTransfer();
    expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(ActionEvents.InvalidFlagTransfer);
  });

  it('should call onObservable with onRequestFlagTransfer', () => {
    service.onRequestFlagTransfer();
    expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(ActionEvents.RequestedFlagTransfer);
  });

  it('should call onObservable with  onAcceptFlagRequest', () => {
    service.onAcceptFlagRequest();
    expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(ActionEvents.AcceptFlagTransfer);
  });

  it('should call onObservable with onRefuseFlagRequest', () => {
    service.onRefuseFlagRequest();
    expect(socketClientServiceSpy.onObservable).toHaveBeenCalledWith(ActionEvents.RefuseFlagTransfer);
  });

  describe('sendBoardSpaceship', () => {
    it('should send BoardSpaceship event with correct data', () => {
      const mockRoomId = 'room123';
      const mockPosition: Vec2 = { x: 4, y: 7 };
      const mockMoveType = MoveType.ArrowMove;
  
      service.sendBoardSpaceship(mockRoomId, mockPosition, mockMoveType);
  
      expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
        ActionEvents.BoardSpaceship,
        { roomId: mockRoomId, newPosition: mockPosition, moveType: mockMoveType }
      );
    });
  });

  describe('onSpaceShipBoarded', () => {
    it('should call onObservable with BoardedSpaceship and return observable', () => {
      const mockBoard: GameBoard = { tiles: [] };
      const mockPayload = {
        board: mockBoard,
        newPosition: { x: 2, y: 3 },
        moveType: MoveType.ArrowMove
      };
  
      const mockObservable = of(mockPayload);
      socketClientServiceSpy.onObservable.and.returnValue(mockObservable);
  
      const result$ = service.onSpaceShipBoarded();
  
      expect(socketClientServiceSpy.onObservable)
        .toHaveBeenCalledWith(ActionEvents.BoardedSpaceship);
  
      result$.subscribe(value => {
        expect(value).toEqual(mockPayload);
      });
    });
  });

  describe('sendUnBoardSpaceship', () => {
    it('should send UnboardSpaceShip event with correct data', () => {
      const mockRoomId = 'roomXYZ';
      const mockPosition: Vec2 = { x: 10, y: 5 };
      const mockMoveType = MoveType.BoardedSpaceship;
  
      service.sendUnBoardSpaceship(mockRoomId, mockPosition, mockMoveType);
  
      expect(socketClientServiceSpy.send).toHaveBeenCalledWith(
        ActionEvents.UnboardSpaceShip,
        { roomId: mockRoomId, newPosition: mockPosition, moveType: mockMoveType }
      );
    });
  });

  describe('onSpaceShipUnBoarded', () => {
    it('should call onObservable with UnboardedSpaceship and return observable', () => {
      const mockBoard: GameBoard = { tiles: [] };
      const mockPayload = {
        board: mockBoard,
        newPosition: { x: 9, y: 9 },
        moveType: MoveType.BoardedSpaceship
      };
  
      const mockObservable = of(mockPayload);
      socketClientServiceSpy.onObservable.and.returnValue(mockObservable);
  
      const result$ = service.onSpaceShipUnBoarded();
  
      expect(socketClientServiceSpy.onObservable)
        .toHaveBeenCalledWith(ActionEvents.UnboardedSpaceship);
  
      result$.subscribe(value => {
        expect(value).toEqual(mockPayload);
      });
    });
  });
});