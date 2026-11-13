/* eslint-disable max-lines */
import { TranslateService } from '@ngx-translate/core';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { Component, Input, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CharacterInfoComponent } from '@app/components/character-info/character-info.component';
import { GameBoardComponent } from '@app/components/game-board/game-board.component';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { TurnPhase } from '@app/enums/turn-phases.enum';
import { GamePageComponent } from '@app/pages/game-page/game-page.component';
import { CombatSocketService } from '@app/services/combat-sockets/combat-socket.service';
import { CombatService } from '@app/services/combat/combat.service';
import { FlagTransferService } from '@app/services/flag-transfer/flag-transfer.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { Team } from '@common/enums/team.enum';
import { Combat } from '@common/interfaces/combat/combat.interface';
import { Player } from '@common/interfaces/player.interface';
import { TeamInfo } from '@common/interfaces/team-info.interface';
import { mockPlayers as players } from '@common/mocks/player-mocks';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { provideFrenchTranslations } from 'src/test-utils/french-translations.test-utils';

describe('GamePageComponent', () => {
    let mockWalletStore: { rewardFor: jasmine.Spy };
    let component: GamePageComponent;
    let fixture: ComponentFixture<GamePageComponent>;
    let mockGameCoordinator: jasmine.SpyObj<GameCoordinatorService>;
    let mockCombatSocket: jasmine.SpyObj<CombatSocketService>;
    let mockCombatService: jasmine.SpyObj<CombatService>;
    let mockRouter: jasmine.SpyObj<Router>;
    let mockFlagTransfer: jasmine.SpyObj<FlagTransferService>;

    let combatStateSubject: BehaviorSubject<Combat | null>;

    let players$: Subject<Player[]>;
    let teams$: Subject<TeamInfo[]>;
    let gameAbandoned$: Subject<void>;
    let gameTerminated$: Subject<string>;
    let ctfGameOver$: Subject<{ message: string; winner: string; isVictory: boolean }>;

    const mockPlayers: Player[] = [players[0], players[1], players[2]];
    const mockTeams: TeamInfo[] = [];

    beforeEach(async () => {
        mockWalletStore = { rewardFor: jasmine.createSpy('rewardFor').and.returnValue(null) };
        combatStateSubject = new BehaviorSubject<Combat | null>(null);
        players$ = new Subject();
        teams$ = new Subject();
        gameAbandoned$ = new Subject();
        gameTerminated$ = new Subject();
        ctfGameOver$ = new Subject<{ message: string; winner: string; isVictory: boolean }>();

        mockGameCoordinator = jasmine.createSpyObj('GameCoordinatorService', [
            'initEventListeners',
            'cleanupGame',
            'stopTurn',
            'abandonGame',
            'activateActionMode',
            'increaseAction'
        ]);

        mockFlagTransfer = jasmine.createSpyObj('FlagTransferService', [
            'refuse',
            'accept',
            'initListeners',
            'clearRefuseMessage',
            'getTeamColor'

        ]);
        mockFlagTransfer.initListeners.and.stub();
        mockFlagTransfer.clearRefuseMessage.and.stub();
        mockFlagTransfer.getTeamColor.and.returnValue(Team.TeamA);

        mockCombatSocket = jasmine.createSpyObj('CombatSocketService', [
            'onCombatStarted',
            'onCombatTimerTick',
            'onCombatRoundReport',
            'onNewRound',
            'onCombatEnded',
            'makeChoice',
            'closePopup',
            'onFriendlyFireWarning'
        ]);

        mockCombatService = jasmine.createSpyObj<CombatService>('CombatService', ['reset'], {
            combatState$: combatStateSubject.asObservable(),

        });

        mockRouter = jasmine.createSpyObj('Router', ['navigate']);

        Object.defineProperty(mockGameCoordinator, 'players$', {
            get: () => players$,
        });
        Object.defineProperty(mockGameCoordinator, 'teams$', {
            get: () => teams$,
        });
        Object.defineProperty(mockGameCoordinator, 'gameAbandoned$', {
            get: () => gameAbandoned$,
        });
        Object.defineProperty(mockGameCoordinator, 'gameTerminated$', {
            get: () => gameTerminated$,
        });
        Object.defineProperty(mockGameCoordinator, 'players', {
            get: () => mockPlayers,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'teams', {
            get: () => mockTeams,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'gameMode', {
            get: () => GameType.Classic,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'myPlayer', {
            get: () => players[0],
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'currPlayer', {
            get: () => players[0],
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'nextPlayer', {
            get: () => players[1],
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
            get: () => true,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'isDebugMode', {
            get: () => false,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'turnPhase', {
            get: () => TurnPhase.Turn,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'roomId', {
            get: () => '123',
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'nActionsRemaining', {
            get: () => 1,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'isActionMode', {
            get: () => false,
            configurable: true,
        });
        Object.defineProperty(mockGameCoordinator, 'boardSize', {
            get: () => BoardSize.Small,
            configurable: true,
        });

        Object.defineProperty(mockGameCoordinator, 'ctfGameOver$', {
            get: () => ctfGameOver$,
        });

        mockCombatSocket.onCombatStarted.and.returnValue(of());
        mockCombatSocket.onCombatTimerTick.and.returnValue(of());
        mockCombatSocket.onCombatRoundReport.and.returnValue(of());
        mockCombatSocket.onNewRound.and.returnValue(of());
        mockCombatSocket.onCombatEnded.and.returnValue(of());
        mockCombatSocket.makeChoice.and.returnValue();
        mockCombatSocket.closePopup.and.returnValue();

        await TestBed.configureTestingModule({
            imports: [GamePageComponent],
            providers: [
        { provide: WalletStoreService, useValue: mockWalletStore },
        provideFrenchTranslations(),
                { provide: GameCoordinatorService, useValue: mockGameCoordinator },
                { provide: CombatSocketService, useValue: mockCombatSocket },
                { provide: CombatService, useValue: mockCombatService },
                { provide: Router, useValue: mockRouter },
                { provide: FlagTransferService, useValue: mockFlagTransfer }
            ],
            schemas: [NO_ERRORS_SCHEMA],
        })
            .overrideComponent(GamePageComponent, {
                remove: {
                    imports: [
                        GameBoardComponent,
                        CharacterInfoComponent
                    ]
                },
                add: {
                    imports: [
                        MockGameBoardComponent,
                        MockCharacterInfoComponent,
                    ]
                }
            })
            .compileComponents();

        fixture = TestBed.createComponent(GamePageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    describe('timerLabel', () => {
        it('should identify the transition countdown', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Transition,
                configurable: true,
            });

            expect(component['timerLabel']).toBe('game.nextTurn');
        });

        it('should identify the active turn timer', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Turn,
                configurable: true,
            });

            expect(component['timerLabel']).toBe('game.time');
        });
    });

    afterEach(() => {
        fixture.destroy();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('terminationMessage', () => {
        it('should be the server message alone when the game paid nothing', () => {
            component['message'] = 'Partie terminée';
            expect(component['terminationMessage']).toBe('Partie terminée');
        });

        it('should add what the game paid', () => {
            mockWalletStore.rewardFor.and.returnValue({ roomId: '123', amount: 50, isWinner: true });
            component['message'] = 'Partie terminée';

            expect(component['terminationMessage']).toBe('Partie terminée Victoire ! Vous gagnez 50 pièces.');
            expect(mockWalletStore.rewardFor).toHaveBeenCalledWith('123');
        });

        it('should be null without a message', () => {
            expect(component['terminationMessage']).toBeNull();
        });
    });

    describe('ngOnInit', () => {
        it('should call history.pushState', async () => {
            const pushStateSpy = spyOn(history, 'pushState');
            await component.ngOnInit();
            expect(pushStateSpy).toHaveBeenCalledWith(null, '', window.location.href);
        });

        it('should initialize event listeners', async () => {
            await component.ngOnInit();
            expect(mockGameCoordinator.initEventListeners).toHaveBeenCalled();
        });

        it('should set players, teams, and game mode from coordinator', async () => {
            await component.ngOnInit();
            expect(component['players']).toEqual(mockPlayers);
            expect(component['teams']).toEqual(mockTeams);
            expect(component['currentGameMode']).toEqual(GameType.Classic);
        });
    });

    describe('ngOnDestroy', () => {
        it('should unsubscribe from all subscriptions', () => {
            spyOn(component['subscriptions'], 'unsubscribe');
            component.ngOnDestroy();
            expect(component['subscriptions'].unsubscribe).toHaveBeenCalled();
        });

        it('should call cleanupGame', () => {
            component.ngOnDestroy();
            expect(mockGameCoordinator.cleanupGame).toHaveBeenCalled();
        });
    });

    describe('handleUnload', () => {
        it('should call abandonGame when triggered', () => {
            component.handleUnload();
            expect(mockGameCoordinator.abandonGame).toHaveBeenCalled();
        });
    });

    describe('endTurn', () => {
        it('should call stopTurn', () => {
            component['endTurn']();
            expect(mockGameCoordinator.stopTurn).toHaveBeenCalled();
        });
    });

    describe('onGameOver', () => {
        beforeEach(() => {
            jasmine.clock().install();
        });

        afterEach(() => {
            jasmine.clock().uninstall();
        });

        it('should set victory message when player wins', () => {
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            const myName = players[0].character.characterName!;
            component['onGameOver']({ winner: myName });

            expect(component['gameOverMessage']).toBe('Tu as gagné la partie ! Félicitations !');
            expect(component['gameOverWinner']).toBe(myName);
        });

        it('should set defeat message when other player wins', () => {
            const winnerName = 'OtherPlayer';
            component['onGameOver']({ winner: winnerName });

            expect(component['gameOverMessage']).toBe(`Fin de la partie ! ${winnerName} a remporté la victoire.`);
            expect(component['gameOverWinner']).toBe(winnerName);
        });

    });

    describe('abandonGame', () => {
        it('should call abandonGame', () => {
            component['abandonGame']();
            expect(mockGameCoordinator.abandonGame).toHaveBeenCalled();
        });

        it('should not warn of a final departure in a drop-in/drop-out game (#122)', () => {
            Object.defineProperty(mockGameCoordinator, 'isDropInDropOut', { value: false, configurable: true });
            expect(component['abandonConfirmation']).toBe('game.abandonConfirmation');

            Object.defineProperty(mockGameCoordinator, 'isDropInDropOut', { value: true, configurable: true });
            expect(component['abandonConfirmation']).toBe('game.abandonConfirmationDropIn');
        });
    });

    describe('handleBrowserBack', () => {
        it('should prevent default, abandon game, and navigate', () => {
            const event = new PopStateEvent('popstate');
            spyOn(event, 'preventDefault');

            component.handleBrowserBack(event);

            expect(event.preventDefault).toHaveBeenCalled();
            expect(mockGameCoordinator.abandonGame).toHaveBeenCalled();
            expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
        });
    });

    describe('createCustomMessage', () => {
        it('should return victory message when game is over and player won', () => {
            const myName = players[0].character.characterName;
            component['gameOverWinner'] = myName;

            const message = component['createCustomMessage']();

            expect(message).toBe('Tu as remporté la partie !');
        });

        it('should return defeat message when game is over and player lost', () => {
            component['gameOverWinner'] = 'OtherPlayer';

            const message = component['createCustomMessage']();

            expect(message).toBe('OtherPlayer a remporté la partie !');
        });

        it('should return combat message when spectating combat', () => {
            component['isSpectatingCombat'] = true;
            component['combatPlayers'] = {
                attacker: players[0].character.characterName,
                defender: players[1].character.characterName
            };

            const message = component['createCustomMessage']();

            expect(message).toBe('Combat en cours...');
        });

        it('should return transition message when in transition phase', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Transition,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => false,
                configurable: true,
            });

            Object.defineProperty(mockGameCoordinator, 'myPlayer', {
                get: () => mockPlayers[0],
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'nextPlayer', {
                get: () => mockPlayers[0],
            });

            const message = component['createCustomMessage']();

            expect(message).toBe('Tu es le prochain !');
        });

        it('should return next player name in transition when not my turn', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Transition,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => false,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'nextPlayer', {
                get: () => players[1],
                configurable: true,
            });

            const message = component['createCustomMessage']();

            expect(message).toBe(`Prochain joueur : ${players[1].character.characterName}`);
        });

        it('should return turn message when it is my turn', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Turn,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });

            const message = component['createCustomMessage']();

            expect(message).toBe("C'est ton tour !");
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('.debug-badge')).toBeNull();
            expect(fixture.nativeElement.querySelector('.page-title')?.textContent.trim()).toBe("C'est ton tour !");
        });

        it('should follow the active language', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Turn,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });
            const translate = TestBed.inject(TranslateService);
            translate.setTranslation('en', { game: { yourTurn: 'It’s your turn!' } });
            translate.use('en');

            expect(component['createCustomMessage']()).toBe('It’s your turn!');
        });

        it('should return current player name when not my turn', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Turn,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => false,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'currPlayer', {
                get: () => players[1],
                configurable: true,
            });

            const message = component['createCustomMessage']();

            expect(message).toBe(`Tour de : ${players[1].character.characterName}`);
        });

        it('should keep the turn message separate from debug mode', () => {
            Object.defineProperty(mockGameCoordinator, 'isDebugMode', {
                get: () => true,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => TurnPhase.Turn,
                configurable: true,
            });
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });

            const message = component['createCustomMessage']();

            expect(message).toBe("C'est ton tour !");
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('.debug-badge')?.textContent).toContain('DÉBOGAGE');
            expect(fixture.nativeElement.querySelector('.page-title')?.textContent.trim()).toBe("C'est ton tour !");
        });

        it('should return default message for no phase', () => {
            Object.defineProperty(mockGameCoordinator, 'turnPhase', {
                get: () => 'phase' as TurnPhase,
                configurable: true,
            });

            const message = component['createCustomMessage']();

            expect(message).toBe('Jeu en cours...');
        });
    });

    describe('activateActionMode', () => {
        it('should call activateActionMode', () => {
            component['toggleActionMode']();
            expect(mockGameCoordinator.activateActionMode).toHaveBeenCalled();
        });
    });

    describe('helpers', () => {
        it('should list players who left after the active ones, keeping their order', () => {
            const left = { ...players[0], isActive: false };
            const second = { ...players[1], isActive: true };
            const third = { ...players[2], isActive: true };
            component['players'] = [left, second, third];

            expect(component['orderedPlayers']).toEqual([second, third, left]);
        });

        it('should list no players when there are none', () => {
            component['players'] = null;
            expect(component['orderedPlayers']).toEqual([]);
        });

        it('should check if player is current player', () => {
            Object.defineProperty(mockGameCoordinator, 'currPlayer', {
                get: () => players[0],
                configurable: true,
            });

            expect(component['isCurrentPlayer'](players[0])).toBeTrue();
            expect(component['isCurrentPlayer'](players[1])).toBeFalse();
        });

        it('should check if player is my player', () => {
            Object.defineProperty(mockGameCoordinator, 'myPlayer', {
                get: () => players[0],
                configurable: true,
            });

            expect(component['isMyPlayer'](players[0])).toBeTrue();
            expect(component['isMyPlayer'](players[1])).toBeFalse();
        });

        it('should return isMyTurn from coordinator', () => {
            Object.defineProperty(mockGameCoordinator, 'isMyTurn', {
                get: () => true,
                configurable: true,
            });

            expect(component['isMyTurn']()).toBeTrue();
        });

        it('should return true if action is allowed', () => {
            Object.defineProperty(mockGameCoordinator, 'nActionsRemaining', {
                get: () => 1,
                configurable: true,
            });

            expect(component['isActionAllowed']()).toBeTrue();
        });

        it('should return false if no actions remaining', () => {
            Object.defineProperty(mockGameCoordinator, 'nActionsRemaining', {
                get: () => 0,
                configurable: true,
            });

            expect(component['isActionAllowed']()).toBeFalse();
        });

        it('should return player wins', () => {
            const wins = 5;
            const player = { ...players[0], nWins: wins };
            expect(component['getPlayerWins'](player)).toBe(wins);
        });

        it('should return board size as string', () => {
            Object.defineProperty(mockGameCoordinator, 'boardSize', {
                get: () => BoardSize.Small,
                configurable: true,
            });

            expect(component['getBoardSize']()).toBe(`${BoardSize.Small}X${BoardSize.Small}`);
        });

        it('should return action mode status', () => {
            Object.defineProperty(mockGameCoordinator, 'isActionMode', {
                get: () => true,
                configurable: true,
            });

            expect(component['isActionMode']()).toBeTrue();
        });

    });

    describe('setupSubscriptions', () => {
        it('should navigate home when game is abandoned', () => {
            gameAbandoned$.next();

            expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
        });

        it('should set gameovermessage when game is over in ctf mode', () => {
            ctfGameOver$.next({ message: 'game over', winner: 'Bob', isVictory: false });

            expect(component['gameOverMessage']).toBe('game over');
            expect(component['gameOverWinner']).toBe('Bob');
        });

        it('should clear session storage and set message when game is terminated', () => {
            spyOn(sessionStorage, 'removeItem');
            const message = 'Game terminated!';

            gameTerminated$.next(message);

            expect(sessionStorage.removeItem).toHaveBeenCalledWith(SessionStorageKeys.PlayerName);
            expect(sessionStorage.removeItem).toHaveBeenCalledWith(SessionStorageKeys.OrganiserSocketId);
            expect(component['message']).toBe(message);
        });

        it('should update players when players$ emits', () => {
            const newPlayers = [players[0], players[1]];

            players$.next(newPlayers);

            expect(component['players']).toEqual(newPlayers);
        });

        it('should update teams when teams$ emits', () => {
            const newTeams: TeamInfo[] = [];

            teams$.next(newTeams);

            expect(component['teams']).toEqual(newTeams);
        });
    });


    describe('setupCombatListeners', () => {
        const attackerName = players[0].character.characterName;
        const defenderName = players[1].character.characterName;

        const mockCombat: Combat = {
            roomId: 'room1',
            combatRoomId: 'combat1',
            attacker: {
                player: players[0],
                isOnIce: false
            },
            defender: {
                player: players[1],
                isOnIce: false
            },
            isFinished: false,
            winner: null
        };

        it('should reset combat state when combat is null', () => {
            combatStateSubject.next(null);

            expect(component['isSpectatingCombat']).toBeFalse();
            expect(component['combatPlayers']).toBeNull();
        });

        it('should not spectate when my player is attacker', () => {
            Object.defineProperty(mockGameCoordinator, 'myPlayer', {
                get: () => players[0],
                configurable: true,
            });

            combatStateSubject.next(mockCombat);

            expect(component['isSpectatingCombat']).toBeFalse();
            expect(component['combatPlayers']).toEqual({ attacker: attackerName, defender: defenderName });
        });

        it('should not spectate when my player is defender', () => {
            Object.defineProperty(mockGameCoordinator, 'myPlayer', {
                get: () => players[1],
                configurable: true,
            });

            combatStateSubject.next(mockCombat);

            expect(component['isSpectatingCombat']).toBeFalse();
            expect(component['combatPlayers']).toEqual({ attacker: attackerName, defender: defenderName });
        });

        it('should spectate when my player is not involved in combat', () => {
            Object.defineProperty(mockGameCoordinator, 'myPlayer', {
                get: () => players[2],
                configurable: true,
            });

            combatStateSubject.next(mockCombat);

            expect(component['isSpectatingCombat']).toBeTrue();
            expect(component['combatPlayers']).toEqual({ attacker: attackerName, defender: defenderName });
        });
    });

    describe('flag transfer actions', () => {

        it('should call flagTransfer.refuse when refuseFlagRequest is invoked', () => {
            component['refuseFlagRequest']();
            expect(mockFlagTransfer.refuse).toHaveBeenCalled();
        });

        it('should call flagTransfer.accept when acceptFlagRequest is invoked', () => {
            component['acceptFlagRequest']();
            expect(mockFlagTransfer.accept).toHaveBeenCalled();
        });

    });

    describe('handleFlagTransferAction', () => {
        it('should accept flag request when action is accept', () => {
            component['handleFlagTransferAction']('accept');
            expect(mockFlagTransfer.accept).toHaveBeenCalled();
        });

        it('should reject flag request when action is reject', () => {
            component['handleFlagTransferAction']('reject');
            expect(mockFlagTransfer.refuse).toHaveBeenCalled();
        });
    });

    describe('clearRefuseMessage', () => {
        it('should call clearRefuseMessage from service', () => {
            component['clearRefuseMessage']();
            expect(mockFlagTransfer.clearRefuseMessage).toHaveBeenCalled();
        });
    });
    

});

// === COMPONENT MOCKS === //

@Component({
    selector: 'app-game-board',
    template: '<div>Mock GameBoard</div>',
    standalone: true
})
class MockGameBoardComponent {
    @Input() isActionMode = false;
    getBoardSize() { return '10x10'; }
}


@Component({
    selector: 'app-character-info',
    template: '<div>Mock CharacterInfo</div>',
    standalone: true
})
class MockCharacterInfoComponent {
    @Input() player!: Player;
}

