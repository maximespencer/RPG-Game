import { Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged, filter } from 'rxjs/operators';

const ROOM_URL_PATTERN = /^\/(wait|game|stats)\/([^/?#]+)(?:\/|[?#]|$)/;

@Injectable({
  providedIn: 'root',
})
export class ActiveGameRoomService {
  readonly roomId$: Observable<string | null>;
  readonly isInGame$: Observable<boolean>;

  private readonly roomIdSubject: BehaviorSubject<string | null>;
  private readonly isInGameSubject: BehaviorSubject<boolean>;

  constructor(private readonly router: Router) {
    this.roomIdSubject = new BehaviorSubject<string | null>(ActiveGameRoomService.extractRoomId(this.router.url));
    this.isInGameSubject = new BehaviorSubject<boolean>(ActiveGameRoomService.extractSection(this.router.url) === 'game');

    this.roomId$ = this.roomIdSubject.pipe(distinctUntilChanged());
    this.isInGame$ = this.isInGameSubject.pipe(distinctUntilChanged());

    // Subscribed eagerly (not lazily via roomId$/isInGame$) so the BehaviorSubjects
    // stay current even while nothing is displaying them - e.g. the chat panels only
    // exist in the DOM while expanded, and a subscriber that starts after navigation
    // has already happened must still see the current room, not a stale one.
    this.router.events.pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd)).subscribe((event) => {
      this.roomIdSubject.next(ActiveGameRoomService.extractRoomId(event.urlAfterRedirects));
      this.isInGameSubject.next(ActiveGameRoomService.extractSection(event.urlAfterRedirects) === 'game');
    });
  }

  private static extractRoomId(url: string): string | null {
    return ROOM_URL_PATTERN.exec(url)?.[2] ?? null;
  }

  private static extractSection(url: string): string | null {
    return ROOM_URL_PATTERN.exec(url)?.[1] ?? null;
  }
}
