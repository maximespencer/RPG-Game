/* eslint-disable max-lines */
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { CombatMessages } from '@app/enums/combat-messages.enum';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { CombatService } from '@app/services/combat/combat.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { GameSocketService } from '@app/services/game-sockets/game-socket.service';
import { BONUS_VALUE, DEFAULT_VALUE } from '@common/constants/combat.consts';
import { TIMEOUT_DURATION } from '@common/constants/consts';
import { POPUP_TIMEOUT } from '@common/constants/time.consts';
import { BoardSize } from '@common/enums/board-size.enum';
import { CombatChoice } from '@common/enums/combat-choice.enum';
import { TileType } from '@common/enums/tile-type.enum';
import { CombatPlayer } from '@common/interfaces/combat/combat-player.interface';
import { CombatRoundReport } from '@common/interfaces/combat/combat-round-report.interface';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { GameBoard } from '@common/interfaces/game-board.interface';
import { Player } from '@common/interfaces/player.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { of, Subject, Subscription } from 'rxjs';
import { makeGameBoard } from 'src/test-utils/make-board.function.test-utils';
import { CombatComponent } from './combat.component';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('CombatComponent', () => {
    let component: CombatComponent;
    let fixture: ComponentFixture<CombatComponent>;

    let combatSocketService: jasmine.SpyObj<CombatSocketService>;
    let gameSocketService: jasmine.SpyObj<GameSocketService>;
    let gameCoordinatorService: jasmine.SpyObj<GameCoordinatorService>;
    let combatService: jasmine.SpyObj<CombatService>;

    const mockPlayer1 = structuredClone(mockPlayers[0]);
    const mockPlayer2 = structuredClone(mockPlayers[2]);
    const mockPlayer3 = structuredClone(mockPlayers[1]);

    const mockCombatPlayer1: CombatPlayer = {
        player: structuredClone(mockPlayer1),
        isOnIce: false,
        choice: undefined,
    };

    const mockCombatPlayer2: CombatPlayer = {
        player: structuredClone(mockPlayer2),
        isOnIce: false,
        choice: undefined,
    };

    const mockCombatPlayer3: CombatPlayer = {
        player: structuredClone(mockPlayer3),
        isOnIce: false,
        choice: undefined,
    };

    const makeMockCombat = (attacker: CombatPlayer, defender: CombatPlayer): Combat => ({
        roomId: '123',
        combatRoomId: 'combatRoom1',
        attacker: structuredClone(attacker),
        defender: structuredClone(defender),
        isFinished: false,
        winner: null,
    });

    const mockBoard = makeGameBoard(BoardSize.Small, TileType.Sky);

    const tickValue = 3100;

    beforeEach(async () => {
        combatSocketService = jasmine.createSpyObj('CombatSocketService', [
            'makeChoice',
            'closePopup',
            'onCombatStarted',
            'onCombatRoundReport',
            'onNewRound',
            'onCombatEnded',
            'onCombatTimerTick'
        ]);

        combatSocketService.onCombatTimerTick.and.returnValue(of({ remaining: 0 }));

        gameSocketService = jasmine.createSpyObj('GameSocketService', ['onGameOver']);

        gameCoordinatorService = jasmine.createSpyObj('GameCoordinatorService', [
            'stopTurn',
            'updateAfterCombat'
        ]);

        Object.defineProperty(gameCoordinatorService, 'myPlayer', {
            get: () => mockCombatPlayer1.player,
            configurable: true,
        });
        Object.defineProperty(gameCoordinatorService, 'currPlayer', {
            get: () => mockCombatPlayer2.player,
            configurable: true,
        });
        Object.defineProperty(gameCoordinatorService, 'isMyTurn', {
            get: () => false,
            configurable: true,
        });
        Object.defineProperty(gameCoordinatorService, 'roomId', {
            get: () => '123',
            configurable: true,
        });

        combatService = jasmine.createSpyObj('CombatService', ['updateCombatState']);

        await TestBed.configureTestingModule({
            imports: [CombatComponent],
            providers: [provideFrenchTranslations(), 
                { provide: CombatSocketService, useValue: combatSocketService },
                { provide: GameSocketService, useValue: gameSocketService },
                { provide: GameCoordinatorService, useValue: gameCoordinatorService },
                { provide: CombatService, useValue: combatService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(CombatComponent);
        component = fixture.componentInstance;

        component['myPlayer'] = mockCombatPlayer1.player;
    });

    it('should create component and init subscriptions', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: attacker.player,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));

        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(combatService.updateCombatState).toHaveBeenCalledWith(combat);
    });

    it('should call combatService.updateCombatState with null when combat ends', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const endCombatSubject = new Subject<{ combat: Combat; winner: Player | null; board: GameBoard; players: Player[]; roomId: string }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(endCombatSubject);
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        combatService.updateCombatState.calls.reset();

        endCombatSubject.next({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        });

        expect(combatService.updateCombatState).toHaveBeenCalledWith(null);
    });

    it('should call combatService.updateCombatState with null on game over', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const gameOverSubject = new Subject<{ winner: string; roomId: string }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));

        gameSocketService.onGameOver.and.returnValue(gameOverSubject);

        component.ngOnInit();

        combatService.updateCombatState.calls.reset();

        gameOverSubject.next({ winner: 'TestCharacter1', roomId: '123' });

        expect(combatService.updateCombatState).toHaveBeenCalledWith(null);
    });

    it('should handle scrollCombatLogToBottom when combatLogContainer is undefined', fakeAsync(() => {
        (component as unknown as Record<string, unknown>)['combatLogContainer'] = undefined;

        expect(() => {
            component['scrollCombatLogToBottom']();
            tick(0);
        }).not.toThrow();
    }));

    it('should handle endCombat when winner is null and not my turn', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['myPlayer'] = attacker.player;
        Object.defineProperty(gameCoordinatorService, 'isMyTurn', {
            get: () => false,
            configurable: true
        });

        component['initCombatState'](combat);

        component['endCombat'](combat, null);
        tick(TIMEOUT_DURATION);

        expect(component['isResultPopupVisible']).toBeFalse();
        expect(component['isPopupVisible']).toBeFalse();
    }));

    it('should initialize combat state correctly with all properties', () => {
        const player1HP = 5;
        const player2HP = 4;
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        attacker.player.nLifePoints = 5;
        defender.player.nLifePoints = 4;

        const combat = makeMockCombat(attacker, defender);

        component['initCombatState'](combat);

        expect(component['player1'].character.characterName).toBe('TestCharacter1');
        expect(component['player2'].character.characterName).toBe('TestCharacter3');
        expect(component['player1MaxHP']).toBe(BONUS_VALUE);
        expect(component['player2MaxHP']).toBe(DEFAULT_VALUE);
        expect(component['player1HP']).toBe(player1HP);
        expect(component['player2HP']).toBe(player2HP);
        expect(component['combatRoomId']).toBe('combatRoom1');
    });

    it('should call ngOnDestroy and cleanup subscriptions', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const cleanupSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'cleanupSubscriptions');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();
        component.ngOnDestroy();

        expect(cleanupSpy).toHaveBeenCalled();
    });

    it('should handle combat round report and update combat state', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const roundReportSubject = new Subject<{ combat: Combat; report: CombatRoundReport }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(roundReportSubject);
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component['myPlayer'] = attacker.player;
        component.ngOnInit();

        const updateCombatStateSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'updateCombatState');
        const resetActionStateSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'resetActionState');

        roundReportSubject.next({ combat, report: completeReport });

        expect(updateCombatStateSpy).toHaveBeenCalledWith(combat);
        expect(resetActionStateSpy).toHaveBeenCalled();
    });

    it('should format message with variables correctly in handleRoundReport', () => {
        const report: CombatRoundReport = {
            attackerName: 'Player1',
            defenderName: 'Player2',
            damageToDefender: 3,
            damageToAttacker: 2,
            attackerAttackRoll: 5,
            attackerDefenseRoll: 3,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 2,
        };

        component['handleRoundReport'](report);

        const logText = component['combatLog'].join(' ');
        expect(logText).toContain('Player1');
        expect(logText).toContain('Player2');
        expect(logText).toContain('3');
        expect(logText).toContain('2');
    });

    it('should start combat correctly and log messages', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['startCombat'](combat);
        expect(component['isPopupVisible']).toBeTrue();
        expect(component['combatLog'].join('\n')).toContain('TestCharacter1');
        expect(component['combatLog'].length).toBeGreaterThanOrEqual(1);
    });

    it('should handle new round and reset state', () => {
        component['startNewRound']();
        expect(component['combatLog'].join(' ')).toContain(CombatMessages.Separator);
        expect(component['combatLog'].join(' ')).toContain('Choisissez votre posture');
    });

    it('should show and close result popup', () => {
        component['showResultPopup']('Victory!');
        expect(component['isResultPopupVisible']).toBeTrue();
        component['closeResultPopup']();
        expect(component['isResultPopupVisible']).toBeFalse();
    });

    it('should update combat state', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['initCombatState'](combat);
        const hp1 = component['player1HP'];
        combat.attacker.player.nLifePoints = 2;
        component['updateCombatState'](combat);
        expect(component['player1HP']).not.toEqual(hp1);
    });

    it('should compute max life points based on attribute', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const withBonus = component['getMaxLifePoints'](attacker);
        const withoutBonus = component['getMaxLifePoints'](defender);
        expect(withBonus).toBe(BONUS_VALUE);
        expect(withoutBonus).toBe(DEFAULT_VALUE);
    });

    it('should detect isMyCombat correctly', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['myPlayer'] = attacker.player;
        expect(component['isMyCombat'](combat)).toBeTrue();

        const outsider = mockCombatPlayer3;
        const combat2 = { ...combat, attacker: outsider, defender: outsider };
        expect(component['isMyCombat'](combat2)).toBeFalse();
    });

    it('should handle round report logs correctly', () => {
        const report: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter2',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };
        component['handleRoundReport'](report);
        expect(component['combatLog'].join(' ')).toContain('inflige');
    });

    it('should end combat with winner and trigger popup', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['myPlayer'] = attacker.player;
        component['initCombatState'](combat);
        component['endCombat'](combat, attacker.player);
        expect(component['combatResultMessage']).toContain('gagné');
        tick(tickValue);
    }));

    it('should end combat with draw', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['initCombatState'](combat);
        component['endCombat'](combat, null);
        expect(component['combatResultMessage']).toContain('Match nul');
        tick(tickValue);
    }));

    it('should handle game over correctly', fakeAsync(() => {
        const data = { winner: 'TestCharacter1', roomId: '123' };
        const emitSpy = spyOn(component['gameOverEvent'], 'emit');
        component['handleGameOver'](data);
        expect(component['combatLog'].join(' ')).toContain('FIN DE LA PARTIE');
        tick(POPUP_TIMEOUT);
        expect(emitSpy).toHaveBeenCalledWith({ winner: 'TestCharacter1' });
    }));

    it('should select action atk and send choice', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        component['myPlayer'] = attacker.player;
        component['player1'] = attacker.player;
        component['player2'] = defender.player;
        component['combatRoomId'] = 'combatRoom1';
        component['choiceSubmitted'] = false;

        component['selectAction']('atk');
        expect(combatSocketService.makeChoice).toHaveBeenCalled();
        expect(component['combatLog'].join(' ')).toContain('En attente');
    });

    it('should not select action if already submitted', () => {
        component['choiceSubmitted'] = true;
        component['selectAction']('atk');
        expect(combatSocketService.makeChoice).not.toHaveBeenCalled();
    });

    it('should cleanup subscriptions', () => {
        const sub = new Subscription();
        const unsubscribeSpy = spyOn(sub, 'unsubscribe');
        component['subscriptions'] = [sub];
        component['cleanupSubscriptions']();
        expect(unsubscribeSpy).toHaveBeenCalled();
    });

    it('should close popup and reset state', () => {
        component['isPopupVisible'] = true;
        component['selectedAction'] = 'atk';
        component['combatLog'] = ['a'];
        component['closePopup']();
        expect(component['isPopupVisible']).toBeFalse();
        expect(component['combatLog']).toEqual([]);
        expect(component['selectedAction']).toBeNull();
    });

    it('should scroll combat log to bottom safely', fakeAsync(() => {
        const mockScroll = jasmine.createSpyObj('nativeElement', ['scrollTop', 'scrollHeight'], { scrollTop: 0, scrollHeight: 100 });
        (component)['combatLogContainer'] = { nativeElement: mockScroll };
        component['combatLog'] = ['Message'];
        component['scrollCombatLogToBottom']();
        tick(0);
        expect((component)['combatLogContainer'].nativeElement.scrollTop).toBeDefined();
    }));

    it('should reset action state properly', () => {
        component['selectedAction'] = 'atk';
        component['choiceSubmitted'] = true;
        component['resetActionState']();
        expect(component['selectedAction']).toBeNull();
        expect(component['choiceSubmitted']).toBeFalse();
    });

    it('should add log and call scroll function', () => {
        const scrollSpy = spyOn(component as unknown as { scrollCombatLogToBottom: jasmine.Spy }, 'scrollCombatLogToBottom');
        component['combatLog'] = [];
        component['addLog']('New log message');
        expect(component['combatLog']).toContain('New log message');
        expect(scrollSpy).toHaveBeenCalled();
    });

    it('should handle handleRoundReport with zero damage correctly', () => {
        const report: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter2',
            damageToDefender: 0,
            damageToAttacker: 0,
            attackerAttackRoll: 1,
            attackerDefenseRoll: 1,
            defenderAttackRoll: 1,
            defenderDefenseRoll: 1,
        };

        component['myPlayer'] = mockCombatPlayer1.player;
        component['handleRoundReport'](report);
        expect(component['combatLog'].length).toBeGreaterThan(0);
    });

    it('should handle endCombat when no winner', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        component['initCombatState'](combat);
        component['isPopupVisible'] = true;
        component['endCombat'](combat, null);

        expect(component['isResultPopupVisible']).toBeTrue();
        expect(component['isPopupVisible']).toBeFalse();

        tick(TIMEOUT_DURATION);
    }));

    it('should handle endCombat when winner is not me', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['myPlayer'] = defender.player;
        component['initCombatState'](combat);
        component['endCombat'](combat, attacker.player);

        expect(component['combatResultMessage']).toContain('TestCharacter1');
        tick(TIMEOUT_DURATION);
    }));

    it('should not throw when cleanupSubscriptions is called with empty list', () => {
        component['subscriptions'] = [];

        expect(() => component['cleanupSubscriptions']()).not.toThrow();
    });

    it('should close result popup reset message', () => {
        component['combatResultMessage'] = 'Victoire !';
        component['isResultPopupVisible'] = true;
        component['closeResultPopup']();

        expect(component['combatResultMessage']).toBeNull();
        expect(component['isResultPopupVisible']).toBeFalse();
    });

    it('should handle startCombat multiple log entries', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['startCombat'](combat);

        expect(component['combatLog'].length).toBeGreaterThanOrEqual(1);
        expect(component['isPopupVisible']).toBeTrue();
    });

    it('should call combatSocketService.closePopup when winner is current player', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['initCombatState'](combat);
        const winner = gameCoordinatorService.currPlayer ?? mockCombatPlayer1.player;

        component['endCombat'](combat, winner);

        tick(TIMEOUT_DURATION);

        expect(combatSocketService.closePopup).toHaveBeenCalled();
        expect(gameCoordinatorService.stopTurn).not.toHaveBeenCalled();
    }));

    it('should call gameCoordinator.stopTurn when it is my turn but not current player', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['myPlayer'] = attacker.player;
        component['initCombatState'](combat);
        const winner = defender.player;

        Object.defineProperty(gameCoordinatorService, 'isMyTurn', {
            get: () => true,
            configurable: true
        });

        component['endCombat'](combat, winner);
        tick(TIMEOUT_DURATION);

        expect(combatSocketService.closePopup).toHaveBeenCalled();
    }));

    it('should call endCombat when onCombatEnded is triggered for my combat', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);
        const endCombatSubject = new Subject<{ combat: Combat; winner: Player | null; board: GameBoard; players: Player[]; roomId: string }>();

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        combatSocketService.onCombatEnded.and.returnValue(endCombatSubject);
        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component['myPlayer'] = attacker.player;
        fixture.detectChanges();

        const endCombatSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'endCombat');

        endCombatSubject.next({
            combat,
            winner: attacker.player,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123'
        });

        expect(gameCoordinatorService.updateAfterCombat).toHaveBeenCalledWith(mockBoard, [attacker.player, defender.player]);
        expect(endCombatSpy).toHaveBeenCalledWith(combat, attacker.player);
    }));

    it('should call gameCoordinator.stopTurn when it is my turn and winner is not current player', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const mockGameCoordinator: Partial<GameCoordinatorService> = {
            roomId: '123',
            myPlayer: defender.player,
            currPlayer: attacker.player,
            isMyTurn: true,
            stopTurn: jasmine.createSpy('stopTurn'),
        };

        const mockCombatSocketService: Partial<CombatSocketService> = {
            closePopup: jasmine.createSpy('closePopup'),
        };

        (component as unknown as { gameCoordinator: GameCoordinatorService }).gameCoordinator = mockGameCoordinator as GameCoordinatorService;
        (component as unknown as { combatSocketService: CombatSocketService }).combatSocketService =
            mockCombatSocketService as CombatSocketService;

        component['initCombatState'](combat);
        const winner = defender.player;

        component['endCombat'](combat, winner);
        tick(TIMEOUT_DURATION);

        expect(mockGameCoordinator.stopTurn).toHaveBeenCalledTimes(1);
        expect(mockCombatSocketService.closePopup).not.toHaveBeenCalled();
    }));

    it('should not select action if combatRoomId is not set', () => {
        component['combatRoomId'] = '';
        component['choiceSubmitted'] = false;
        component['selectAction']('atk');
        expect(combatSocketService.makeChoice).not.toHaveBeenCalled();
    });

    it('should select defense action and send choice', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        component['myPlayer'] = attacker.player;
        component['player1'] = attacker.player;
        component['player2'] = defender.player;
        component['combatRoomId'] = 'combatRoom1';
        component['choiceSubmitted'] = false;

        component['selectAction']('def');
        expect(combatSocketService.makeChoice).toHaveBeenCalledWith('combatRoom1', 'TestCharacter1', CombatChoice.Defense);
        expect(component['selectedAction']).toBe('def');
        expect(component['choiceSubmitted']).toBeTrue();
    });

    it('should not process combat events for combats I am not involved in', () => {
        const attacker = mockCombatPlayer3;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter2',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        component['myPlayer'] = mockCombatPlayer1.player;

        const startCombatSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'startCombat');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(startCombatSpy).not.toHaveBeenCalled();
    });

    it('should handle onCombatRoundReport for combat I am not involved in', () => {
        const attacker = mockCombatPlayer3;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter2',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        component['myPlayer'] = mockCombatPlayer1.player;

        const handleRoundReportSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'handleRoundReport');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(handleRoundReportSpy).not.toHaveBeenCalled();
    });

    it('should handle onNewRound for combat I am not involved in', () => {
        const attacker = mockCombatPlayer3;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter2',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        component['myPlayer'] = mockCombatPlayer1.player;

        const startNewRoundSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'startNewRound');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(startNewRoundSpy).not.toHaveBeenCalled();
    });

    it('should handle onCombatEnded for combat I am not involved in', () => {
        const attacker = mockCombatPlayer3;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter2',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        component['myPlayer'] = mockCombatPlayer1.player;

        const endCombatSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'endCombat');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(endCombatSpy).not.toHaveBeenCalled();
    });

    it('should call combatService.updateCombatState when combat starts', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        expect(combatService.updateCombatState).toHaveBeenCalledWith(combat);
    });

    it('should call combatService.updateCombatState with null when combat ends', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const endCombatSubject = new Subject<{ combat: Combat; winner: Player | null; board: GameBoard; players: Player[]; roomId: string }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(endCombatSubject);
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();

        combatService.updateCombatState.calls.reset();

        endCombatSubject.next({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        });

        expect(combatService.updateCombatState).toHaveBeenCalledWith(null);
    });

    it('should call combatService.updateCombatState with null on game over', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const gameOverSubject = new Subject<{ winner: string; roomId: string }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));

        gameSocketService.onGameOver.and.returnValue(gameOverSubject);

        component.ngOnInit();

        combatService.updateCombatState.calls.reset();

        gameOverSubject.next({ winner: 'TestCharacter1', roomId: '123' });

        expect(combatService.updateCombatState).toHaveBeenCalledWith(null);
    });

    it('should handle scrollCombatLogToBottom when combatLogContainer is undefined', fakeAsync(() => {
        (component as unknown as Record<string, unknown>)['combatLogContainer'] = undefined;

        expect(() => {
            component['scrollCombatLogToBottom']();
            tick(0);
        }).not.toThrow();
    }));

    it('should handle endCombat when winner is null and not my turn', fakeAsync(() => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        component['myPlayer'] = attacker.player;
        component['initCombatState'](combat);
        component['endCombat'](combat, null);
        tick(TIMEOUT_DURATION);

        expect(component['isResultPopupVisible']).toBeFalse();
        expect(component['isPopupVisible']).toBeFalse();
    }));

    it('should initialize combat state correctly with all properties', () => {
        const player1HP = 5;
        const player2HP = 4;
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        attacker.player.nLifePoints = 5;
        defender.player.nLifePoints = 4;

        const combat = makeMockCombat(attacker, defender);

        component['initCombatState'](combat);

        expect(component['player1'].character.characterName).toBe('TestCharacter1');
        expect(component['player2'].character.characterName).toBe('TestCharacter3');
        expect(component['player1MaxHP']).toBe(BONUS_VALUE);
        expect(component['player2MaxHP']).toBe(DEFAULT_VALUE);
        expect(component['player1HP']).toBe(player1HP);
        expect(component['player2HP']).toBe(player2HP);
        expect(component['combatRoomId']).toBe('combatRoom1');
    });

    it('should call ngOnDestroy and cleanup subscriptions', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const cleanupSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'cleanupSubscriptions');

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(of({ combat, report: completeReport }));
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component.ngOnInit();
        component.ngOnDestroy();

        expect(cleanupSpy).toHaveBeenCalled();
    });

    it('should handle combat round report and update combat state', () => {
        const attacker = mockCombatPlayer1;
        const defender = mockCombatPlayer2;
        const combat = makeMockCombat(attacker, defender);

        const completeReport: CombatRoundReport = {
            attackerName: 'TestCharacter1',
            defenderName: 'TestCharacter3',
            damageToDefender: 2,
            damageToAttacker: 1,
            attackerAttackRoll: 3,
            attackerDefenseRoll: 2,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 1,
        };

        const roundReportSubject = new Subject<{ combat: Combat; report: CombatRoundReport }>();

        combatSocketService.onCombatStarted.and.returnValue(of(combat));
        combatSocketService.onCombatRoundReport.and.returnValue(roundReportSubject);
        combatSocketService.onNewRound.and.returnValue(of(combat));
        combatSocketService.onCombatEnded.and.returnValue(of({
            combat,
            winner: null,
            board: mockBoard,
            players: [attacker.player, defender.player],
            roomId: '123',
        }));
        gameSocketService.onGameOver.and.returnValue(of({ winner: 'TestCharacter1', roomId: '123' }));

        component['myPlayer'] = attacker.player;
        component.ngOnInit();

        const updateCombatStateSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'updateCombatState');
        const resetActionStateSpy = spyOn(component as unknown as Record<string, jasmine.Spy>, 'resetActionState');

        roundReportSubject.next({ combat, report: completeReport });

        expect(updateCombatStateSpy).toHaveBeenCalledWith(combat);
        expect(resetActionStateSpy).toHaveBeenCalled();
    });

    it('should format message with variables correctly in handleRoundReport', () => {
        const report: CombatRoundReport = {
            attackerName: 'Player1',
            defenderName: 'Player2',
            damageToDefender: 3,
            damageToAttacker: 2,
            attackerAttackRoll: 5,
            attackerDefenseRoll: 3,
            defenderAttackRoll: 4,
            defenderDefenseRoll: 2,
        };

        component['handleRoundReport'](report);

        const logText = component['combatLog'].join(' ');
        expect(logText).toContain('Player1');
        expect(logText).toContain('Player2');
        expect(logText).toContain('3');
        expect(logText).toContain('2');
    });
    
    
});
