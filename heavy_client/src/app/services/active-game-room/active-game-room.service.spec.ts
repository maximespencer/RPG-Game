import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { ActiveGameRoomService } from './active-game-room.service';

describe('ActiveGameRoomService', () => {
  let events$: Subject<NavigationEnd>;
  let routerSpy: { events: Subject<NavigationEnd>; url: string };

  function createService(initialUrl: string): ActiveGameRoomService {
    events$ = new Subject<NavigationEnd>();
    routerSpy = { events: events$, url: initialUrl };

    TestBed.configureTestingModule({
      providers: [ActiveGameRoomService, { provide: Router, useValue: routerSpy }],
    });

    return TestBed.inject(ActiveGameRoomService);
  }

  function navigateTo(url: string): void {
    events$.next(new NavigationEnd(1, url, url));
  }

  it('should be null when the initial url is not a wait or game route', (done) => {
    const service = createService('/home');
    service.roomId$.subscribe((roomId) => {
      expect(roomId).toBeNull();
      done();
    });
  });

  it('should extract the roomId from an initial wait url', (done) => {
    const service = createService('/wait/ROOM123/4');
    service.roomId$.subscribe((roomId) => {
      expect(roomId).toBe('ROOM123');
      done();
    });
  });

  it('should extract the roomId from an initial game url', (done) => {
    const service = createService('/game/ROOM123/map1');
    service.roomId$.subscribe((roomId) => {
      expect(roomId).toBe('ROOM123');
      done();
    });
  });

  it('should update the roomId when navigating from home into a game', () => {
    const service = createService('/home');
    const emitted: (string | null)[] = [];
    service.roomId$.subscribe((roomId) => emitted.push(roomId));

    navigateTo('/wait/ROOM456/4');

    expect(emitted).toEqual([null, 'ROOM456']);
  });

  it('should become null when navigating away from a game back to home', () => {
    const service = createService('/wait/ROOM456/4');
    const emitted: (string | null)[] = [];
    service.roomId$.subscribe((roomId) => emitted.push(roomId));

    navigateTo('/home');

    expect(emitted).toEqual(['ROOM456', null]);
  });

  it('should not emit duplicate values for consecutive navigations within the same room', () => {
    const service = createService('/wait/ROOM456/4');
    const emitted: (string | null)[] = [];
    service.roomId$.subscribe((roomId) => emitted.push(roomId));

    navigateTo('/game/ROOM456/map1');

    expect(emitted).toEqual(['ROOM456']);
  });

  it('should give a late subscriber the current room, not the room at construction time', () => {
    const service = createService('/home');

    navigateTo('/wait/ROOM789/4');

    const emitted: (string | null)[] = [];
    service.roomId$.subscribe((roomId) => emitted.push(roomId));

    expect(emitted).toEqual(['ROOM789']);
  });

  it('should give a late isInGame$ subscriber the current state, not the state at construction time', () => {
    const service = createService('/home');

    navigateTo('/game/ROOM789/map1');

    const emitted: boolean[] = [];
    service.isInGame$.subscribe((isInGame) => emitted.push(isInGame));

    expect(emitted).toEqual([true]);
  });

  it('keeps the same party through wait, game and statistics, then removes it in menus', () => {
    const service = createService('/wait/ROOM1/4');
    const rooms: (string | null)[] = [];
    service.roomId$.subscribe((room) => rooms.push(room));
    navigateTo('/game/ROOM1/map1');
    navigateTo('/stats/ROOM1');
    expect(rooms).toEqual(['ROOM1']);
    navigateTo('/home');
    expect(rooms).toEqual(['ROOM1', null]);
  });

  it('does not offer party chat during character creation', () => {
    const service = createService('/join/form/ROOM1/4');
    const rooms: (string | null)[] = [];
    service.roomId$.subscribe((room) => rooms.push(room));
    navigateTo('/creation/form/map1/4');
    expect(rooms).toEqual([null]);
  });

  describe('isInGame$', () => {
    it('should be false in the waiting room', (done) => {
      const service = createService('/wait/ROOM123/4');
      service.isInGame$.subscribe((isInGame) => {
        expect(isInGame).toBeFalse();
        done();
      });
    });

    it('should be true once in an active game', (done) => {
      const service = createService('/game/ROOM123/map1');
      service.isInGame$.subscribe((isInGame) => {
        expect(isInGame).toBeTrue();
        done();
      });
    });

    it('should turn true when navigating from the waiting room into the game', () => {
      const service = createService('/wait/ROOM123/4');
      const emitted: boolean[] = [];
      service.isInGame$.subscribe((isInGame) => emitted.push(isInGame));

      navigateTo('/game/ROOM123/map1');

      expect(emitted).toEqual([false, true]);
    });
  });
});
