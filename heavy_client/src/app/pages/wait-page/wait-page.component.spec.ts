import { Component, CUSTOM_ELEMENTS_SCHEMA, Input, NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { ChatBoxComponent } from '@app/components/chatbox/chatbox.component';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { WaitingRoomSocketService } from '@app/services/waiting-room-sockets/waiting-room-socket.service';
import { GameType } from '@common/enums/game-type.enum';
import { ProfileType } from '@common/enums/profile-type.enum';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { mockPlayers } from '@common/mocks/player-mocks';
import { BehaviorSubject, of } from 'rxjs';
import { WaitPageComponent } from './wait-page.component';

@Component({
    selector: 'app-chatbox',
    template: '<div></div>',
    standalone: true
})
class MockChatBoxComponent {
    @Input() roomId: string | null = null;
    @Input() myPlayerName: string = '';
}

describe('WaitPageComponent', () => {
    let component: WaitPageComponent;
    let fixture: ComponentFixture<WaitPageComponent>;
    let mockRouter: jasmine.SpyObj<Router>;
    let mockWaitingRoomService: jasmine.SpyObj<WaitingRoomSocketService>;
    let mockGameCoordinator: jasmine.SpyObj<GameCoordinatorService>;
    let mockSocketService: jasmine.SpyObj<SocketClientService>;


    const nMaxPlayerRoute = 4;

    beforeEach(async () => {
        mockRouter = jasmine.createSpyObj('Router', ['navigate']);
        mockWaitingRoomService = jasmine.createSpyObj('WaitingRoomSocketService', [
            'emitKickPlayer',
            'emitPlayerQuit',
            'emitStartGame',
            'setupRoom',
            'initializeConnection'
        ]);
        mockGameCoordinator = jasmine.createSpyObj('GameCoordinatorService', ['initGame']);

        mockSocketService = jasmine.createSpyObj('SocketClientService', [
            'onObservable',
            'send'
        ]);
        mockSocketService.send.and.stub();
        const mockJoinGameSocketService: jasmine.SpyObj<JoinGameSocketService> =
            jasmine.createSpyObj('JoinGameSocketService', ['getGameType']);
        mockJoinGameSocketService.getGameType.and.returnValue(of(GameType.Classic));

        Object.defineProperty(mockGameCoordinator, 'myPlayer', {
            get: () => mockPlayers[0],
            configurable: true,
        });

        await TestBed.configureTestingModule({
            imports: [WaitPageComponent],
            providers: [
                { provide: Router, useValue: mockRouter },
                { provide: WaitingRoomSocketService, useValue: mockWaitingRoomService },
                { provide: GameCoordinatorService, useValue: mockGameCoordinator },
                { provide: SocketClientService, useValue: mockSocketService },
                { provide: JoinGameSocketService, useValue: mockJoinGameSocketService },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: { paramMap: convertToParamMap({ roomId: 'room123', maxPlayers: `${nMaxPlayerRoute}` }) },
                    },

                },
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['signOut']) },
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA, NO_ERRORS_SCHEMA]
        })
            .overrideComponent(WaitPageComponent, {
                remove: { imports: [ChatBoxComponent] },
                add: { imports: [MockChatBoxComponent] },
            })
            .compileComponents();

        fixture = TestBed.createComponent(WaitPageComponent);
        component = fixture.componentInstance;

        spyOn(sessionStorage, 'getItem').and.callFake((key: string) => {
            if (key === 'organizerSocketId') return 'socketOrg';
            if (key === 'playerName') return 'p1';
            return null;
        });

        spyOn(sessionStorage, 'removeItem');
        spyOn(sessionStorage, 'setItem');
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should call initializeSockets on init and set roomId/organizerSocketId/maxPlayers', () => {
        const spyInit = spyOn(component, 'initializeSockets').and.callThrough();
        component.ngOnInit();
        expect(spyInit).toHaveBeenCalled();
        expect(component['roomId']).toBe('room123');
        expect(component['nMaxPlayers']).toBe(nMaxPlayerRoute);
        expect(component['organizerSocketId']).toBe('socketOrg');
    });

    it('should emit kick player', () => {
        component['roomId'] = 'r1';
        component.removePlayer('p2');
        expect(mockWaitingRoomService.emitKickPlayer).toHaveBeenCalledWith('r1', 'p2');
    });

    it('should quit and clear session + emit quit', () => {
        component['roomId'] = 'r1';
        component.quit();
        expect(sessionStorage.removeItem).toHaveBeenCalledWith('organizerSocketId');
        expect(sessionStorage.removeItem).toHaveBeenCalledWith(SessionStorageKeys.PlayerName);
        expect(mockWaitingRoomService.emitPlayerQuit).toHaveBeenCalledWith('r1');
    });

    it('should start game', () => {
        component['roomId'] = 'r1';
        component.startGame();
        expect(mockWaitingRoomService.emitStartGame).toHaveBeenCalledWith('r1');
    });

    it('should return to home and clear kicking message', () => {
        component['kickingMessage'] = 'You were kicked';
        component.returnToHome();
        expect(component['kickingMessage']).toBeNull();
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
    });

    it('should initialize socket only if roomId exists', () => {
        component['roomId'] = 'r123';
        component.initializeSockets();
        expect(mockWaitingRoomService.setupRoom).toHaveBeenCalledWith(
            'r123',
            jasmine.any(Function),
            jasmine.any(Function),
            jasmine.any(Function),
            jasmine.any(Function)
        );
    });

    it('should not initialize socket if no roomId', () => {
        component['roomId'] = null;
        mockWaitingRoomService.setupRoom.calls.reset();
        component.initializeSockets();
        expect(mockWaitingRoomService.setupRoom).not.toHaveBeenCalled();
    });

    it('should handle players update and set organizer flag correctly', () => {
        const players: Player[] = [{ socketId: 'gew', character: { characterName: 'p1' } } as Player];
        component['handlePlayersUpdate'](players);
        expect(component.players).toEqual(players);
        expect(component['isCurrentOrganizer']).toBeTrue();
    });

    it('should handle players update and not set organizer if player name differs', () => {
        const players: Player[] = [{ socketId: 'fesv', character: { characterName: 'p2' } } as Player];
        component['handlePlayersUpdate'](players);
        expect(component['isCurrentOrganizer']).toBeFalse();
    });

    it('should handle message correctly', () => {
        component['handleMessage']('You are kicked');
        expect(component['kickingMessage']).toBe('You are kicked');
    });

    it('should handle game init and navigate when socket.id exists', () => {
        const mockGame: Game = { roomId: 'r1', mapId: 'm1' } as Game;
        component['handleGameInit'](mockGame);
        expect(mockGameCoordinator.initGame).toHaveBeenCalledWith(mockGame);
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/game', 'r1', 'm1']);
    });

    it('should handleDeconnexion and emit player quit if playerName or roomId exist', () => {
        component['roomId'] = 'room123';
        (sessionStorage.getItem as jasmine.Spy).and.callFake((key: string) => {
            if (key === SessionStorageKeys.PlayerName) return 'player1';
            return null;
        });

        component.handleDeconnexion();

        expect(mockWaitingRoomService.emitPlayerQuit).toHaveBeenCalledWith('room123');
    });

    it('should return true if a player is my player', () => {
        expect(component['isMyPlayer'](mockPlayers[0])).toBeTrue();
    });

    it('should return false if a player is not my player', () => {
        expect(component['isMyPlayer'](mockPlayers[1])).toBeFalse();
    });

    it('should emitAddBot with correct params and close form when adding virtual player', () => {
        component['roomId'] = 'room999';
        mockWaitingRoomService.emitAddBot = jasmine.createSpy();
        const spyCloseForm = spyOn(component as unknown as { closeVirtualPlayerForm: () => void }, 'closeVirtualPlayerForm');

        component['handleAddVirtualPlayer'](ProfileType.Aggressive);

        expect(mockWaitingRoomService.emitAddBot).toHaveBeenCalledWith('room999', { profile: ProfileType.Aggressive });
        expect(spyCloseForm).toHaveBeenCalled();
    });

    it('should not emitAddBot if roomId is null', () => {
        component['roomId'] = null;
        mockWaitingRoomService.emitAddBot = jasmine.createSpy();

        component['handleAddVirtualPlayer'](ProfileType.Defensive);

        expect(mockWaitingRoomService.emitAddBot).not.toHaveBeenCalled();
    });

    it('should open the virtual player form', () => {
        component['isVirtualFormOpen'] = false;
        component['openVirtualPlayerForm']();
        expect(component['isVirtualFormOpen']).toBeTrue();
    });

    it('should close the virtual player form', () => {
        component['isVirtualFormOpen'] = true;
        component['closeVirtualPlayerForm']();
        expect(component['isVirtualFormOpen']).toBeFalse();
    });

    describe('disableStartButton', () => {

        it('should return true when there are fewer than 2 players', () => {
            component.players = [{},] as Player[];
            component['currentGameMode'] = GameType.Classic;

            expect(component['disableStartButton']()).toBeTrue();
        });

        it('should return false when there are at least 2 players in Classic mode', () => {
            component.players = [{}, {}] as Player[];
            component['currentGameMode'] = GameType.Classic;

            expect(component['disableStartButton']()).toBeFalse();
        });

        it('should return true in CTF mode when number of players is odd', () => {
            component.players = [{}, {}, {}] as Player[];
            component['currentGameMode'] = GameType.Ctf;

            expect(component['disableStartButton']()).toBeTrue();
        });

        it('should return false in CTF mode when number of players is even', () => {
            component.players = [{}, {}, {}, {}] as Player[];
            component['currentGameMode'] = GameType.Ctf;

            expect(component['disableStartButton']()).toBeFalse();
        });

        it('should return true in CTF mode when fewer than 2 players', () => {
            component.players = [{}] as Player[];
            component['currentGameMode'] = GameType.Ctf;

            expect(component['disableStartButton']()).toBeTrue();
        });

    });

    describe('nEmptySlots getter', () => {
        it('should return empty array when players equal max players', () => {
            component['nMaxPlayers'] = 4;
            component.players = [{}, {}, {}, {}] as Player[];

            expect(component['nEmptySlots']).toEqual([]);
        });

        it('should return array with correct number of empty slots', () => {
            component['nMaxPlayers'] = 6;
            component.players = [{}, {}] as Player[];

            const result = component['nEmptySlots'];
            expect(result.length).toBe(component['nMaxPlayers'] - component.players.length);
        });
    });
});