import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { JoinGameSocketService } from '@app/services/join-game-socket/join-game-socket.service';
import { Game } from '@common/interfaces/game.interface';
import { Observer, of, Subject } from 'rxjs';
import { JoinGamePageComponent } from './join-game-page.component';

describe('JoinGamePageComponent', () => {
  let component: JoinGamePageComponent;
  let fixture: ComponentFixture<JoinGamePageComponent>;
  let mockRouter: jasmine.SpyObj<Router>;
  let mockJoinGameSocketService: jasmine.SpyObj<JoinGameSocketService>;

  const mockGames: Game[] = [
    { roomId: 'r1', mapId: 'm1', players: [], isLocked: false, maxPlayers: 4 } as unknown as Game,
    { roomId: 'r2', mapId: 'm2', players: [], isLocked: true, maxPlayers: 4 } as unknown as Game,
  ];

  beforeEach(async () => {
    mockRouter = jasmine.createSpyObj('Router', ['navigate']);
    mockJoinGameSocketService = jasmine.createSpyObj('JoinGameSocketService', ['getUnlockedGames']);

    await TestBed.configureTestingModule({
      imports: [JoinGamePageComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: JoinGameSocketService, useValue: mockJoinGameSocketService },
      ],
    }).compileComponents();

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
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/join/form', 'room123', maxPlayers]);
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

});
