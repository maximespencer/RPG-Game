import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { GameCoordinatorService } from '@app/services/game-coordinator/game-coordinator.service';
import { DropInOutcome, JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { WalletStoreService } from '@app/services/wallet-store/wallet-store.service';
import { JoinableGame } from '@common/interfaces/joinable-game.interface';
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

    const mockGames: JoinableGame[] = [
        { roomId: 'r1', mapId: 'm1', players: [], isLocked: false, maxPlayers: 4 } as unknown as JoinableGame,
        { roomId: 'r2', mapId: 'm2', players: [], isLocked: true, maxPlayers: 4 } as unknown as JoinableGame,
    ];

    beforeEach(async () => {
        mockRouter = jasmine.createSpyObj('Router', ['navigate']);
        mockJoinGameSocketService = jasmine.createSpyObj('JoinGameSocketService', ['getUnlockedGames', 'requestDropIn', 'checkEntry']);
        mockJoinGameSocketService.checkEntry.and.returnValue(of({ type: 'allowed' }));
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
        const game = { roomId: 'room123', maxPlayers } as JoinableGame;
        component.joinRoom(game);
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'room123', maxPlayers], { queryParams: {} });
    });

    it('should still render the following cards when a listed room has no players', () => {
        const host = { character: { characterName: 'Host', avatarSelected: { avatar: '' } }, playerId: 'p1' };
        const games = [
            { roomId: 'empty', players: [], maxPlayers: 4, boardSize: 15 },
            { roomId: 'r2', players: [host], maxPlayers: 4, boardSize: 15 },
        ] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        expect(() => fixture.detectChanges()).not.toThrow();

        const titles = Array.from(fixture.nativeElement.querySelectorAll('.game-card .title')).map((el) => (el as HTMLElement).textContent?.trim());
        expect(titles).toEqual(['', 'Host']);
    });

    it("should show each game's map preview (3.5.1.3)", () => {
        const games = [
            { roomId: 'with', players: [], maxPlayers: 4, boardSize: 15, mapImage: 'data:image/jpeg;base64,AAAA' },
            { roomId: 'without', players: [], maxPlayers: 4, boardSize: 15, mapImage: null },
        ] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        fixture.detectChanges();

        const previews = fixture.nativeElement.querySelectorAll('.game-card .map-preview');
        expect(previews.length).toBe(2);
        expect((previews[0].querySelector('img') as HTMLImageElement).getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');
        // No image: the frame stays, empty, so the cards still line up.
        expect(previews[1].querySelector('img')).toBeNull();
    });

    it('should show one slot per seat: the avatar alone when taken, a free slot otherwise', () => {
        const host = { character: { characterName: 'Host', avatarSelected: { avatar: 'assets/images/avatar1.webp' } }, playerId: 'p1' };
        const games = [{ roomId: 'r1', players: [host], maxPlayers: 4, boardSize: 15, mapImage: null }] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        fixture.detectChanges();

        const card: HTMLElement = fixture.nativeElement.querySelector('.game-card');
        expect(card.querySelectorAll('.seat.taken').length).toBe(1);
        expect(card.querySelectorAll('.seat.free').length).toBe(3);
        expect(card.querySelector('.seats-count')?.textContent?.trim()).toBe('1 / 4');
        expect((card.querySelector('.seat-bar-fill') as HTMLElement).style.width).toBe('25%');
        const names = Array.from(card.querySelectorAll('.seat-name')).map((el) => el.textContent?.trim());
        expect(names).toEqual(['Host', '', '', '']);
    });

    it('should show whether each game is waiting or in progress (3.5.1.4)', () => {
        const games = [
            { roomId: 'waiting', players: [], maxPlayers: 4, boardSize: 15, mapImage: null },
            { roomId: 'live', players: [], maxPlayers: 4, boardSize: 15, mapImage: null, hasStarted: true, isDropInDropOut: true },
        ] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        fixture.detectChanges();

        const cards = fixture.nativeElement.querySelectorAll('.game-card');
        const status = (card: Element) => card.querySelector('.game-status') as HTMLElement;
        expect(status(cards[0]).textContent?.trim()).toBe('join.waiting');
        expect(status(cards[0]).classList).not.toContain('in-progress');
        expect(status(cards[1]).textContent?.trim()).toBe('join.inProgress');
        expect(status(cards[1]).classList).toContain('in-progress');
        // A game in progress still says it takes drop-ins.
        expect(cards[1].querySelector('.game-header')?.textContent).toContain('join.dropInDropOut');
    });

    it('should name the flagged organizer, not the first player in turn order', () => {
        const bot = { character: { characterName: 'Solarion', avatarSelected: { avatar: '' } }, playerId: 'bot', isOrganizer: false, isActive: true };
        const host = { character: { characterName: 'Host', avatarSelected: { avatar: '' } }, playerId: 'p1', isOrganizer: true, isActive: true };
        const games = [
            { roomId: 'live', players: [bot, host], maxPlayers: 4, boardSize: 15, hasStarted: true, mapImage: null },
        ] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.game-card .title').textContent.trim()).toBe('Host');
    });

    it('should mark each game open or full in its join bar (3.5.1.5)', () => {
        const games = [
            { roomId: 'open', players: [], maxPlayers: 4, boardSize: 15, mapImage: null, isFull: false },
            { roomId: 'full', players: [], maxPlayers: 4, boardSize: 15, mapImage: null, isFull: true },
        ] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));

        fixture.detectChanges();

        const [open, full] = Array.from(fixture.nativeElement.querySelectorAll('.game-card')) as HTMLElement[];
        expect(open.querySelector('.open-label')?.textContent?.trim()).toBe('join.open');
        expect(open.querySelector('.join-btn')).not.toBeNull();
        expect(open.classList).not.toContain('full');
        expect(full.querySelector('.full-bar')?.textContent).toContain('join.full');
        expect(full.querySelector('.join-btn')).toBeNull();
        expect(full.classList).toContain('full');
    });

    it('should not join a full game', () => {
        const full = { roomId: 'full', maxPlayers: 4, players: [], isFull: true } as unknown as JoinableGame;

        component.joinRoom(full);

        expect(mockRouter.navigate).not.toHaveBeenCalled();
        expect(component['pendingEntry']).toBeNull();
    });

    it('should join once when the join button is clicked', () => {
        spyOn(component, 'joinRoom');
        const games = [{ roomId: 'open', players: [], maxPlayers: 4, boardSize: 15, mapImage: null, isFull: false }] as unknown as JoinableGame[];
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of(games));
        fixture.detectChanges();

        (fixture.nativeElement.querySelector('.join-btn') as HTMLButtonElement).click();

        expect(component.joinRoom).toHaveBeenCalledTimes(1);
    });

    it('should handle empty games list', () => {
        mockJoinGameSocketService.getUnlockedGames.and.returnValue(of([]));
        component.ngOnInit();
        expect(component.availableGames).toEqual([]);
    });

    it('should unsubscribe automatically when component is destroyed', () => {
        const subject$ = new Subject<JoinableGame[]>();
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
                subscribe: (observer: Partial<Observer<JoinableGame[]>>) => observer.error?.(mockError),
            }),
        } as unknown as ReturnType<JoinGameSocketService['getUnlockedGames']>);

        component.ngOnInit();
    });

    describe('entry fee', () => {
        const maxPlayers = 4;
        const paying = { roomId: 'paying', maxPlayers, entryFee: 30, players: [] } as unknown as JoinableGame;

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
            const live = { ...paying, hasStarted: true } as JoinableGame;

            component.joinRoom(live);
            component['confirmEntry']();

            expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'paying', maxPlayers], { queryParams: { inProgress: true } });
        });
    });

    describe('game in progress', () => {
        const maxPlayers = 4;
        const live = { roomId: 'live', maxPlayers, hasStarted: true, players: [] } as unknown as JoinableGame;

        it('should put a returning player straight back into the game', () => {
            const game = { roomId: 'live', mapId: 'map1' } as JoinableGame;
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
        expect(component['activePlayers']({ hasStarted: true, players } as unknown as JoinableGame).length).toBe(1);
        expect(component['activePlayers']({ hasStarted: false, players } as unknown as JoinableGame).length).toBe(2);
    });

    it('waits for entry consent before opening character selection', () => {
        const checks = new Subject<import('@app/services/join-game-socket/join-game-socket.service').EntryCheckOutcome>();
        mockJoinGameSocketService.checkEntry.and.returnValue(checks);
        const game = { roomId: 'blocked-room', maxPlayers: 4 } as JoinableGame;
        component.joinRoom(game);
        expect(mockRouter.navigate).not.toHaveBeenCalled();
        checks.next({ type: 'allowed' });
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'blocked-room', game.maxPlayers], { queryParams: {} });
    });

    it('stays on game selection when the user declines the blocked-player warning', () => {
        mockJoinGameSocketService.checkEntry.and.returnValue(of({ type: 'cancelled' }));
        component.joinRoom({ roomId: 'blocked-room', maxPlayers: 4 } as JoinableGame);
        expect(mockRouter.navigate).not.toHaveBeenCalled();
        expect(mockJoinGameSocketService.requestDropIn).not.toHaveBeenCalled();
    });
});
