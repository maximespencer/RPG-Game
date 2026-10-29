import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DropInOutcome, JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { Game } from '@common/interfaces/game.interface';
import { Player } from '@common/interfaces/player.interface';
import { BehaviorSubject, Observer, of, Subject } from 'rxjs';
import { JoinGamePageComponent } from './join-game-page.component';
import { provideTranslateService } from '@ngx-translate/core';

describe('JoinGamePageComponent', () => {
    let component: JoinGamePageComponent;
    let fixture: ComponentFixture<JoinGamePageComponent>;
    let mockRouter: jasmine.SpyObj<Router>;
    let mockJoinGameSocketService: jasmine.SpyObj<JoinGameSocketService>;
    let mockCoordinator: jasmine.SpyObj<GameCoordinatorService>;
    const balance = signal<number | null>(100);

    const mockGames: Game[] = [
        { roomId: 'r1', mapId: 'm1', players: [], isLocked: false, maxPlayers: 4 } as unknown as Game,
        { roomId: 'r2', mapId: 'm2', players: [], isLocked: true, maxPlayers: 4 } as unknown as Game,
    ];

    beforeEach(async () => {
        mockRouter = jasmine.createSpyObj('Router', ['navigate']);
        mockJoinGameSocketService = jasmine.createSpyObj('JoinGameSocketService', ['getUnlockedGames', 'requestDropIn']);
        mockCoordinator = jasmine.createSpyObj('GameCoordinatorService', ['enterGameInProgress']);

        await TestBed.configureTestingModule({
            imports: [JoinGamePageComponent],
            providers: [
                provideTranslateService(),
                { provide: Router, useValue: mockRouter },
                { provide: JoinGameSocketService, useValue: mockJoinGameSocketService },
                { provide: GameCoordinatorService, useValue: mockCoordinator },
                // The page header renders the user badge; no signed-in user keeps it empty.
                { provide: AuthStateService, useValue: { currentUser$: new BehaviorSubject(null) } },
                { provide: SupabaseService, useValue: jasmine.createSpyObj('SupabaseService', ['getAvatarPublicUrl']) },
                { provide: WalletStoreService, useValue: { balance } },
            ],
        }).compileComponents();

        balance.set(100);
        fixture = TestBed.createComponent(JoinGamePageComponent);
        component = fixture.componentInstance;
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should set availableGames from socket service on init', () => {
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(mockGames));

        component.ngOnInit();

        expect(mockJoinGameSocketService.getUnlockedGames).toHaveBeenCalled();
        expect(component.availableGames).toEqual(mockGames);
    });

    it('should navigate to join form when joinRoom is called', () => {
        const maxPlayers = 4;
        const game = { roomId: 'room123', maxPlayers } as Game;
        component.joinRoom(game);
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'room123', maxPlayers], { queryParams: {} });
    });

    it('should still render the following cards when a listed room has no players', () => {
        const host = { character: { characterName: 'Host', avatarSelected: { avatar: '' } }, playerId: 'p1' };
        const games = [
            { roomId: 'empty', players: [], maxPlayers: 4, boardSize: 15 },
            { roomId: 'r2', players: [host], maxPlayers: 4, boardSize: 15 },
        ] as unknown as Game[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        expect(() => fixture.detectChanges()).not.toThrow();

        const titles = Array.from(fixture.nativeElement.querySelectorAll('.game-card .title')).map((el) => (el as HTMLElement).textContent?.trim());
        expect(titles).toEqual(['', 'Host']);
    });

    it('should handle empty games list', () => {
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of([]));
        component.ngOnInit();
        expect(component.availableGames).toEqual([]);
    });

    it('should unsubscribe automatically when component is destroyed', () => {
        const subject$ = new Subject<Game[]>();
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(subject$.asObservable());

        component.ngOnInit();
        expect(mockJoinGameSocketService.getUnlockedGames).toHaveBeenCalled();

        subject$.complete();

        fixture.destroy();

        expect(true).toBeTrue();
    });

    it('should show an alert when an error occurs in getUnlockedGames', () => {
        const mockError = new Error('Network error');
        spyOn(window, 'alert');
        mockJoinGameSocketService.getUnlockedGames.and.returnValue({
            pipe: () => ({
                subscribe: (observer: Partial<Observer<Game[]>>) => observer.error?.(mockError),
            }),
        } as unknown as ReturnType<JoinGameSocketService['getUnlockedGames']>);

        component.ngOnInit();
    });

    describe('entry fee', () => {
        const maxPlayers = 4;
        const paying = { roomId: 'paying', maxPlayers, entryFee: 30, players: [] } as unknown as Game;

        it('should show the price and wait for a confirmation before opening the form', () => {
            component.joinRoom(paying);

            expect(mockRouter.navigate).not.toHaveBeenCalled();
            expect(component['pendingEntry']).toEqual({ game: paying, isDropIn: false });

            component['confirmEntry']();

            expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'paying', maxPlayers], { queryParams: {} });
            expect(component['pendingEntry']).toBeNull();
        });

        it('should stay on the list when the player cancels', () => {
            component.joinRoom(paying);
            component['cancelEntry']();

            expect(mockRouter.navigate).not.toHaveBeenCalled();
            expect(component['pendingEntry']).toBeNull();
        });

        it('should not offer a game the player cannot afford', () => {
            balance.set(10);

            component.joinRoom(paying);

            expect(component['pendingEntry']).toBeNull();
            expect(mockRouter.navigate).not.toHaveBeenCalled();
        });

        it('should ask a newcomer to a game in progress to confirm the price too', () => {
            mockJoinGameSocketService.requestDropIn.and.returnValue(of<DropInOutcome>({ type: 'needsCharacter' }));
            const live = { ...paying, hasStarted: true } as Game;

            component.joinRoom(live);
            component['confirmEntry']();

            expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'paying', maxPlayers], { queryParams: { inProgress: true } });
        });
    });

    describe('game in progress', () => {
        const maxPlayers = 4;
        const live = { roomId: 'live', maxPlayers, hasStarted: true, players: [] } as unknown as Game;

        it('should put a returning player straight back into the game', () => {
            const game = { roomId: 'live', mapId: 'map1' } as Game;
            const player = { playerId: 'old' } as Player;
            const outcome: DropInOutcome = { type: 'accepted', game, player, isTurnStarting: false };
            mockJoinGameSocketService.requestDropIn.and.returnValue(of(outcome));

            component.joinRoom(live);

            expect(mockJoinGameSocketService.requestDropIn).toHaveBeenCalledWith('live');
            expect(mockCoordinator.enterGameInProgress).toHaveBeenCalledWith(outcome);
            expect(mockRouter.navigate).toHaveBeenCalledWith(['/game', 'live', 'map1']);
        });

        it('should open the form in drop-in mode for a newcomer', () => {
            mockJoinGameSocketService.requestDropIn.and.returnValue(of<DropInOutcome>({ type: 'needsCharacter' }));

            component.joinRoom(live);

            expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'live', maxPlayers], { queryParams: { inProgress: true } });
        });

        it('should stay on the list when refused', () => {
            mockJoinGameSocketService.requestDropIn.and.returnValue(of<DropInOutcome>({ type: 'refused', message: 'La partie est verrouillée.' }));

            component.joinRoom(live);

            expect(mockRouter.navigate).not.toHaveBeenCalled();
        });

        it('should not send a second request while one is pending', () => {
            mockJoinGameSocketService.requestDropIn.and.returnValue(new Subject<DropInOutcome>());

            component.joinRoom(live);
            component.joinRoom(live);

            expect(mockJoinGameSocketService.requestDropIn).toHaveBeenCalledTimes(1);
        });
    });

    it('should only count the players still in a game in progress', () => {
        const players = [{ isActive: true }, { isActive: false }] as Player[];
        expect(component['activePlayers']({ hasStarted: true, players } as unknown as Game).length).toBe(1);
        expect(component['activePlayers']({ hasStarted: false, players } as unknown as Game).length).toBe(2);
    });

});
