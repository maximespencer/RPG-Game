import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChatState, emptyChatState } from '@app/interfaces/chat/chat-state';
import { ChatSessionService } from '@app/services/chat-session/chat-session.service';
import { ChatWindowService } from '@app/services/chat-window/chat-window.service';
import { BehaviorSubject } from 'rxjs';
import { ChatShellComponent } from './chat-shell.component';

describe('ChatShellComponent', () => {
  let fixture: ComponentFixture<ChatShellComponent>;
  let state$: BehaviorSubject<ChatState>;
  let detached$: BehaviorSubject<boolean>;
  let windowService: { detached$: BehaviorSubject<boolean>; error$: BehaviorSubject<string>; canDetach: boolean; detach: jasmine.Spy };
  let dispatch: jasmine.Spy;

  beforeEach(async () => {
    state$ = new BehaviorSubject<ChatState>({ ...emptyChatState(), username: 'Alice', generalJoined: true });
    detached$ = new BehaviorSubject(false);
    dispatch = jasmine.createSpy('dispatch');
    windowService = { detached$, error$: new BehaviorSubject(''), canDetach: true, detach: jasmine.createSpy('detach') };
    await TestBed.configureTestingModule({
      imports: [ChatShellComponent],
      providers: [
        { provide: ChatSessionService, useValue: { state$, dispatch } },
        { provide: ChatWindowService, useValue: windowService },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ChatShellComponent);
    fixture.detectChanges();
  });

  it('starts integrated with a collapsed drawer', () => {
    expect(fixture.nativeElement.querySelector('.chat-drawer.open')).toBeNull();
    fixture.nativeElement.querySelector('.chat-tab').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-drawer.open')).not.toBeNull();
  });

  it('removes the entire drawer when detached and reopens it when attached', () => {
    detached$.next(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-shell')).toBeNull();
    detached$.next(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-drawer.open')).not.toBeNull();
  });

  it('offers detachment in Electron only', () => {
    fixture.nativeElement.querySelector('.window-button').click();
    expect(windowService.detach).toHaveBeenCalledTimes(1);
    windowService.canDetach = false;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.window-button')).toBeNull();
  });

  it('renders channels from the owner state and keeps Journal disabled', () => {
    state$.next({ ...state$.value, partyRoomId: 'ROOM1', activeChannel: 'party' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.party-chat')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.party-chat .tab:disabled').textContent).toContain('Journal');
    fixture.nativeElement.querySelector('.general-tab').click();
    expect(dispatch).toHaveBeenCalledWith({ type: 'select', channel: 'general', version: state$.value.general.version });
    state$.next({ ...state$.value, partyRoomId: null, activeChannel: 'general' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.party-tab')).toBeNull();
  });

  it('renders nothing when signed out', () => {
    state$.next(emptyChatState());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chat-shell')).toBeNull();
  });
});
