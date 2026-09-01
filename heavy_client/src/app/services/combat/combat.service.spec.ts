//
import { TestBed } from '@angular/core/testing';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { v4 as uuidv4 } from 'uuid';
import { CombatService } from './combat.service';

describe('CombatService', () => {
  let service: CombatService;
  let mockCombatSocketService: jasmine.SpyObj<CombatSocketService>;

  beforeEach(() => {
    mockCombatSocketService = jasmine.createSpyObj('CombatSocketService', ['startCombat']);

    TestBed.configureTestingModule({
      providers: [
        CombatService,
        { provide: CombatSocketService, useValue: mockCombatSocketService },
      ],
    });

    service = TestBed.inject(CombatService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call CombatSocketService.startCombat with correct parameters', () => {
    const roomId = 'room1';
    const myPlayer = mockPlayers[0];
    const targetPlayer = mockPlayers[2];
    const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    spyOn(service as unknown as Record<string, jasmine.Spy>, 'startCombat').and.callThrough();
    const fakeUuid = '1234-5678';
    spyOn(uuidv4 as unknown as { bind: () => () => string }, 'bind').and.returnValue(() => fakeUuid);

    service.startCombat(roomId, myPlayer, targetPlayer, mockBoard);

    expect(mockCombatSocketService.startCombat).toHaveBeenCalledTimes(1);
    const args = mockCombatSocketService.startCombat.calls.first().args;

    expect(args[0]).toBe(roomId);
    expect(args[1]).toContain('-');
    expect(args[2]).toEqual({ player: myPlayer, isOnIce: false });
    expect(args[3]).toEqual({ player: targetPlayer, isOnIce: false });
    expect(args[4]).toBe(mockBoard);
  });

  it('should update combat state with new combat', (done) => {
    const mockCombat: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    let skipFirst = true;
    service.combatState$.subscribe(combat => {
      if (skipFirst) {
        skipFirst = false;
        return;
      }
      expect(combat).toBeTruthy();
      if (combat) {
        expect(combat).toEqual(mockCombat);
        expect(combat).not.toBe(mockCombat);
        done();
      }
    });

    service.updateCombatState(mockCombat);
  });

  it('should update combat state with null', (done) => {
    const mockCombat: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    const threeCount = 3;
    let emissionCount = 0;
    service.combatState$.subscribe(combat => {
      emissionCount++;
      if (emissionCount === 1) {
        expect(combat).toBeNull();
      } else if (emissionCount === 2) {
        expect(combat).toEqual(mockCombat);
      } else if (emissionCount === threeCount) {
        expect(combat).toBeNull();
        done();
      }
    });

    service.updateCombatState(mockCombat);
    service.updateCombatState(null);
  });

  it('should emit cloned combat state to prevent mutation', () => {
    const mockCombat: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    let emittedCombat: Combat | null = null;
    const subscription = service.combatState$.subscribe(combat => {
      emittedCombat = combat;
    });

    service.updateCombatState(mockCombat);

    expect(emittedCombat).toBeTruthy();
    if (emittedCombat) {
      expect(emittedCombat).not.toBe(mockCombat);
      expect(emittedCombat).toEqual(mockCombat);
    }

    subscription.unsubscribe();
  });

  it('should handle structuredClone with null value', () => {
    const cloneSpy = spyOn(globalThis, 'structuredClone').and.callThrough();

    service.updateCombatState(null);

    expect(cloneSpy).toHaveBeenCalledWith(null);
  });

  it('should call structuredClone when updating combat state', () => {
    const mockCombat: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    const cloneSpy = spyOn(globalThis, 'structuredClone').and.callThrough();

    service.updateCombatState(mockCombat);

    expect(cloneSpy).toHaveBeenCalledWith(mockCombat);
    expect(cloneSpy).toHaveBeenCalledTimes(1);
  });

  it('should call combatStartedSubject.next with cloned state', () => {
    const mockCombat: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    const nextSpy = spyOn(service.combatStartedSubject, 'next');

    service.updateCombatState(mockCombat);

    expect(nextSpy).toHaveBeenCalledTimes(1);
    const calledWith = nextSpy.calls.first().args[0];
    expect(calledWith).toEqual(mockCombat);
    expect(calledWith).not.toBe(mockCombat);
  });

  it('should call combatStartedSubject.next with null', () => {
    const nextSpy = spyOn(service.combatStartedSubject, 'next');

    service.updateCombatState(null);

    expect(nextSpy).toHaveBeenCalledWith(null);
    expect(nextSpy).toHaveBeenCalledTimes(1);
  });

  it('should emit initial null state', (done) => {
    service.combatState$.subscribe(combat => {
      expect(combat).toBeNull();
      done();
    });
  });

  it('should update combat state multiple times', () => {
    const mockCombat1: Combat = {
      roomId: 'room1',
      combatRoomId: 'combat1',
      attacker: {
        player: mockPlayers[0],
        isOnIce: false
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: false,
      winner: null
    };

    const mockCombat2: Combat = {
      roomId: 'room2',
      combatRoomId: 'combat2',
      attacker: {
        player: mockPlayers[1],
        isOnIce: true
      },
      defender: {
        player: mockPlayers[2],
        isOnIce: false
      },
      isFinished: true,
      winner: mockPlayers[1]
    };

    const emittedStates: (Combat | null)[] = [];
    const emittedStatesLength = 4;

    service.combatState$.subscribe(combat => {
      emittedStates.push(combat);
    });

    service.updateCombatState(mockCombat1);
    service.updateCombatState(mockCombat2);
    service.updateCombatState(null);

    expect(emittedStates.length).toBe(emittedStatesLength);
    expect(emittedStates[0]).toBeNull();
    expect(emittedStates[1]).toEqual(mockCombat1);
    expect(emittedStates[2]).toEqual(mockCombat2);
    expect(emittedStates[3]).toBeNull();
  });

  describe('cannotStartCombat', () => {

    it('should return false if either tile is not found', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const currPlayer = { ...mockPlayers[0], position: { x: 99, y: 99 } };
      const targetPlayer = { ...mockPlayers[1], position: { x: 0, y: 0 } };

      const result = service.cannotStartCombat(currPlayer, targetPlayer, board);

      expect(result).toBeFalse();
    });

    it('should return false if tiles exist but no teleportationData', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const currPlayer = { ...mockPlayers[0], position: board.tiles[0].position };
      const targetPlayer = { ...mockPlayers[1], position: board.tiles[1].position };

      const result = service.cannotStartCombat(currPlayer, targetPlayer, board);

      expect(result).toBeFalse();
    });

    it('should return false if teleportationData exists but IDs are different', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const tileA = board.tiles[0];
      const tileB = board.tiles[1];

      tileA.teleportationData = { sharedId: 'X1', overWrittenTile: tileA, pairIndex: 0 };
      tileB.teleportationData = { sharedId: 'X2', overWrittenTile: tileB, pairIndex: 0 };

      const currPlayer = { ...mockPlayers[0], position: tileA.position };
      const targetPlayer = { ...mockPlayers[1], position: tileB.position };

      const result = service.cannotStartCombat(currPlayer, targetPlayer, board);

      expect(result).toBeFalse();
    });

    it('should return true if both tiles have same teleportation id', () => {
      const board = makeGameBoard(BoardSize.Small, TileType.Sky);

      const tileA = board.tiles[0];
      const tileB = board.tiles[1];

      tileA.teleportationData = { sharedId: 'TP100', overWrittenTile: tileA, pairIndex: 0 };
      tileB.teleportationData = { sharedId: 'TP100', overWrittenTile: tileB, pairIndex: 0 };

      const currPlayer = { ...mockPlayers[0], position: tileA.position };
      const targetPlayer = { ...mockPlayers[1], position: tileB.position };

      const result = service.cannotStartCombat(currPlayer, targetPlayer, board);

      expect(result).toBeTrue();
    });

  });
});