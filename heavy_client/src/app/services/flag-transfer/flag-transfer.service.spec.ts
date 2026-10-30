import { TestBed } from '@angular/core/testing';
import { ActionService } from '@app/services/game-actions/action.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { ActionSocketService } from '@app/services/actions-sockets/actions-sockets.service';
import { TurnSocketService } from '@app/services/turn-sockets/turn-socket.service';
import { Team } from '@common/enums/team.enum';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { Subject, Subscription } from 'rxjs';
import { FlagTransferService } from './flag-transfer.service';
import { FlagTransferRefusal, FlagTransferRefusalReason } from '@common/interfaces/flag-transfer-refusal.interface';
import { TranslateService } from '@ngx-translate/core';

describe('FlagTransferService', () => {
  let service: FlagTransferService;

  let mockActionSocket: ActionSocketService;
  let mockCoordinator: GameCoordinatorService;
  let mockTurnSocket: TurnSocketService;
  let mockActionService: ActionService;


  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let reqSubject: Subject<any>;
  let refuseSubject: Subject<FlagTransferRefusal>;
  let acceptSubject: Subject<string>;
  let timerSubject: Subject<void>;
  let invalidFlagSubject: Subject<void>;

  beforeEach(() => {
    reqSubject = new Subject();
    refuseSubject = new Subject();
    acceptSubject = new Subject();
    timerSubject = new Subject();
    invalidFlagSubject = new Subject();

    mockActionSocket = {
      sendFlagTransferResponse: jasmine.createSpy('sendFlagTransferResponse'),
      onRequestFlagTransfer: () => reqSubject.asObservable(),
      onRefuseFlagRequest: () => refuseSubject.asObservable(),
      onAcceptFlagRequest: () => acceptSubject.asObservable(),
      onInvalidFlagTransfer: () => invalidFlagSubject.asObservable()
    } as unknown as ActionSocketService;

    mockCoordinator = {
      roomId: 'room123',
      getAccessibleTiles: jasmine.createSpy('getAccessibleTiles').and.returnValue([]),
      handleIfTurnShouldEnd: jasmine.createSpy('handleIfTurnShouldEnd'),
      decreaseAction: jasmine.createSpy('decreaseAction')
    } as unknown as GameCoordinatorService;

    mockTurnSocket = {
      onTimerEnd: () => timerSubject.asObservable(),
    } as unknown as TurnSocketService;

    mockActionService = {
      isWaitingForResponse: true
    } as ActionService;

    TestBed.configureTestingModule({
      providers: [
        FlagTransferService,
        { provide: ActionSocketService, useValue: mockActionSocket },
        { provide: GameCoordinatorService, useValue: mockCoordinator },
        { provide: TurnSocketService, useValue: mockTurnSocket },
        { provide: ActionService, useValue: mockActionService },
        // Shows which key and name a text was written with.
        { provide: TranslateService, useValue: { instant: (key: string, params?: { name?: string }) => `${key}:${params?.name}` } },
      ],
    });

    service = TestBed.inject(FlagTransferService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('accept() should do nothing if pendingTransfer is null', () => {
    service.pendingTransfer = null;
    service.accept();
    expect(mockActionSocket.sendFlagTransferResponse).not.toHaveBeenCalled();
  });

  it('accept() should send response and clear state', () => {
    service.pendingTransfer = {
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: true,
    };
    service.flagTransferRequestMessage = 'msg';

    service.accept();

    expect(mockActionSocket.sendFlagTransferResponse).toHaveBeenCalledWith(
      'room123',
      true,
      'A',
      'B',
      true
    );

    expect(service.pendingTransfer).toBeNull();
    expect(service.flagTransferRequestMessage).toBeNull();
  });

  it('refuse() should do nothing if pendingTransfer is null', () => {
    service.pendingTransfer = null;
    service.refuse();
    expect(mockActionSocket.sendFlagTransferResponse).not.toHaveBeenCalled();
  });

  it('refuse() should send response and clear state', () => {
    service.pendingTransfer = {
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: false,
    };

    service.refuse();

    expect(mockActionSocket.sendFlagTransferResponse).toHaveBeenCalledWith(
      'room123',
      false,
      'A',
      'B',
      false
    );
    expect(service.pendingTransfer).toBeNull();
    expect(service.flagTransferRequestMessage).toBeNull();
  });

  it('initListeners() should handle requestFlagTransfer', () => {
    const subs = new Subscription();
    service.initListeners(subs);

    reqSubject.next({
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: true,
    });

    // Written in the user's language from the facts the server sends (3.8.1.6).
    expect(service.flagTransferRequestMessage).toBe('game.flagTransferGiveRequest:A');
    expect(service.pendingTransfer).toEqual({
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: true,
    });
  });

  it('initListeners() should clear state on timerEnd', () => {
    const subs = new Subscription();
    service.pendingTransfer = { currPlayerName: 'X', targetPlayerName: 'Y', isGiving: false };
    service.flagTransferRequestMessage = 'msg';

    service.initListeners(subs);

    timerSubject.next();

    expect(service.pendingTransfer).toBeNull();
    expect(service.flagTransferRequestMessage).toBeNull();
  });

  it('initListeners() should handle refuse message', () => {
    const subs = new Subscription();
    service.initListeners(subs);

    refuseSubject.next({ reason: FlagTransferRefusalReason.Refused, playerName: 'B' });

    expect(service.refuseMessage).toBe('game.flagTransferRefused:B');
  });

  it('initListeners() should word a request for the flag and each refusal reason', () => {
    service.initListeners(new Subscription());

    reqSubject.next({ currPlayerName: 'A', targetPlayerName: 'B', isGiving: false });
    expect(service.flagTransferRequestMessage).toBe('game.flagTransferTakeRequest:A');

    refuseSubject.next({ reason: FlagTransferRefusalReason.Abandoned, playerName: 'B' });
    expect(service.refuseMessage).toBe('game.flagTransferAbandoned:B');

    refuseSubject.next({ reason: FlagTransferRefusalReason.TimedOut, playerName: 'B' });
    expect(service.refuseMessage).toBe('game.flagTransferTimedOut:B');
  });

  it('clearRefuseMessage() should set message to null', () => {
    service.refuseMessage = 'hello';
    service.clearRefuseMessage();
    expect(service.refuseMessage).toBeNull();
  });

  it('getTeamColor() should return null when no teams', () => {
    expect(service.getTeamColor([], { playerId: 'p1' } as Player)).toBeNull();
  });

  it('getTeamColor() should return TeamA if player in teamA', () => {
    const teams = [
      { members: [{ playerId: 'p1' }] },
      { members: [] },
    ] as TeamInfo[];

    expect(service.getTeamColor(teams, { playerId: 'p1' } as Player)).toBe(Team.TeamA);
  });

  it('getTeamColor() should return TeamB if player in teamB', () => {
    const teams = [
      { members: [] },
      { members: [{ playerId: 'p2' }] },
    ] as TeamInfo[];

    expect(service.getTeamColor(teams, { playerId: 'p2' } as Player)).toBe(Team.TeamB);
  });

  it('getTeamColor() should return null when player belongs to none', () => {
    const teams = [
      { members: [{ playerId: 'x' }] },
      { members: [{ playerId: 'y' }] },
    ] as TeamInfo[];

    expect(service.getTeamColor(teams, { playerId: 'p' } as Player)).toBeNull();
  });

  it('initListeners() should set isWaitingForResponse=false on invalid flag transfer', () => {
    const subs = new Subscription();
    service.initListeners(subs);

    mockActionService.isWaitingForResponse = true;

    invalidFlagSubject.next();

    expect(mockActionService.isWaitingForResponse).toBeFalse();
  });

  it('initListeners() should call handleResponse() when flag request is accepted', () => {
    const subs = new Subscription();
    service.initListeners(subs);

    mockActionService.isWaitingForResponse = true;

    acceptSubject.next('accepted');

    expect(mockActionService.isWaitingForResponse).toBeFalse();
    expect(mockCoordinator.decreaseAction).toHaveBeenCalled();
    expect(mockCoordinator.handleIfTurnShouldEnd).toHaveBeenCalledWith([]);
  });

  it('accept() should do nothing if roomId is missing', () => {
    Object.defineProperty(mockCoordinator, 'roomId', {
      get: () => '',
    });
    service.pendingTransfer = {
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: true,
    };
    service.flagTransferRequestMessage = 'msg';

    service.accept();

    expect(mockActionSocket.sendFlagTransferResponse).not.toHaveBeenCalled();
    expect(service.pendingTransfer).not.toBeNull();
    expect(service.flagTransferRequestMessage).toBe('msg');
  });

  it('refuse() should do nothing if roomId is missing', () => {
    Object.defineProperty(mockCoordinator, 'roomId', {
      get: () => '',
    });
    service.pendingTransfer = {
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: false,
    };
    service.flagTransferRequestMessage = 'some message';

    service.refuse();

    expect(mockActionSocket.sendFlagTransferResponse).not.toHaveBeenCalled();
    expect(service.pendingTransfer).toEqual({
      currPlayerName: 'A',
      targetPlayerName: 'B',
      isGiving: false,
    });
    expect(service.flagTransferRequestMessage).toBe('some message');
  });


});
