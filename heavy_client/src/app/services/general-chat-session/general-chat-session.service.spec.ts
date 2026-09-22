import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthMessages } from '@app/enums/auth/auth-messages.enum';
import { AuthStateService } from '@app/services/auth-state/auth-state.service';
import { ChatboxSocketService } from '@app/services/chatbox-socket/chatbox-socket.service';
import { SocketClientService } from '@app/services/client-socket/socket-client.service';
import { SupabaseService } from '@app/services/supabase/supabase.service';
import { AvatarEnum } from '@common/enums/avatar.enum';
import { UserProfile } from '@common/interfaces/user-profile.interface';
import { Session } from '@supabase/supabase-js';
import { BehaviorSubject, Subject } from 'rxjs';
import { GeneralChatSessionService } from './general-chat-session.service';

describe('GeneralChatSessionService', () => {
  let service: GeneralChatSessionService;
  let currentUser$: BehaviorSubject<UserProfile | null>;
  let joined$: Subject<void>;
  let rejected$: Subject<void>;
  let authStateSpy: jasmine.SpyObj<AuthStateService>;
  let supabaseSpy: jasmine.SpyObj<SupabaseService>;
  let chatSocketSpy: jasmine.SpyObj<ChatboxSocketService>;
  let socketClientSpy: jasmine.SpyObj<SocketClientService>;
  let revoked$: Subject<void>;
  let routerSpy: jasmine.SpyObj<Router>;

  const user: UserProfile = { id: 'user-1', username: 'Alice', avatar: AvatarEnum.Avatar1, isOnline: true };
  // eslint-disable-next-line @typescript-eslint/naming-convention -- access_token is the Supabase Session field name
  const session = { access_token: 'token-abc' } as Session;

  beforeEach(() => {
    currentUser$ = new BehaviorSubject<UserProfile | null>(null);
    joined$ = new Subject<void>();
    rejected$ = new Subject<void>();
    revoked$ = new Subject<void>();

    authStateSpy = jasmine.createSpyObj('AuthStateService', ['setCurrentUser'], { currentUser$ });
    supabaseSpy = jasmine.createSpyObj('SupabaseService', ['getSession', 'signOut']);
    supabaseSpy.getSession.and.resolveTo(session);
    supabaseSpy.signOut.and.resolveTo();
    chatSocketSpy = jasmine.createSpyObj('ChatboxSocketService', [
      'joinGeneralChannel',
      'onGeneralChannelJoined',
      'onGeneralChannelJoinRejected',
      'onSessionRevoked',
    ]);
    chatSocketSpy.onGeneralChannelJoined.and.returnValue(joined$.asObservable());
    chatSocketSpy.onGeneralChannelJoinRejected.and.returnValue(rejected$.asObservable());
    chatSocketSpy.onSessionRevoked.and.returnValue(revoked$.asObservable());
    socketClientSpy = jasmine.createSpyObj('SocketClientService', ['disconnect']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    TestBed.configureTestingModule({
      providers: [
        GeneralChatSessionService,
        { provide: AuthStateService, useValue: authStateSpy },
        { provide: SupabaseService, useValue: supabaseSpy },
        { provide: ChatboxSocketService, useValue: chatSocketSpy },
        { provide: SocketClientService, useValue: socketClientSpy },
        { provide: Router, useValue: routerSpy },
      ],
    });

    service = TestBed.inject(GeneralChatSessionService);
  });

  it('should expose a null username when there is no authenticated user', (done) => {
    service.username$.subscribe((username) => {
      expect(username).toBeNull();
      done();
    });
  });

  it('should expose the username and join the general channel with the session token once authenticated', async () => {
    currentUser$.next(user);
    await Promise.resolve();
    await Promise.resolve();

    expect(chatSocketSpy.joinGeneralChannel).toHaveBeenCalledWith('token-abc');

    const usernames: (string | null)[] = [];
    service.username$.subscribe((username) => usernames.push(username));
    expect(usernames).toEqual(['Alice']);
  });

  it('should not join the general channel when there is no active Supabase session', async () => {
    supabaseSpy.getSession.and.resolveTo(null);

    currentUser$.next(user);
    await Promise.resolve();
    await Promise.resolve();

    expect(chatSocketSpy.joinGeneralChannel).not.toHaveBeenCalled();
  });

  it('should disconnect the socket and clear the username on logout', async () => {
    currentUser$.next(user);
    await Promise.resolve();
    await Promise.resolve();

    currentUser$.next(null);

    expect(socketClientSpy.disconnect).toHaveBeenCalled();

    const usernames: (string | null)[] = [];
    service.username$.subscribe((username) => usernames.push(username));
    expect(usernames).toEqual([null]);
  });

  it('should report isJoined true once GeneralChannelJoined is received', () => {
    const joinedStates: boolean[] = [];
    service.isJoined$.subscribe((isJoined) => joinedStates.push(isJoined));

    currentUser$.next(user);
    joined$.next();

    expect(joinedStates).toEqual([false, true]);
  });

  it('should keep isJoined false when the join is rejected', () => {
    const joinedStates: boolean[] = [];
    service.isJoined$.subscribe((isJoined) => joinedStates.push(isJoined));

    currentUser$.next(user);
    rejected$.next();

    expect(joinedStates).toEqual([false, false]);
  });

  it('should reset isJoined to false on logout', () => {
    const joinedStates: boolean[] = [];
    service.isJoined$.subscribe((isJoined) => joinedStates.push(isJoined));

    currentUser$.next(user);
    joined$.next();
    currentUser$.next(null);

    expect(joinedStates).toEqual([false, true, false]);
  });

  it('should stop reacting to a stale join confirmation after logging out and back in', () => {
    const joinedStates: boolean[] = [];
    service.isJoined$.subscribe((isJoined) => joinedStates.push(isJoined));

    currentUser$.next(user);
    currentUser$.next(null);
    joined$.next();

    expect(joinedStates).toEqual([false, false]);
  });

  describe('session revoked', () => {
    it('should sign out and send the user back to the welcome page when the session is taken over', async () => {
      currentUser$.next(user);

      revoked$.next();
      await Promise.resolve();
      await Promise.resolve();

      expect(supabaseSpy.signOut).toHaveBeenCalled();
      expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(null);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/welcome'], { state: { toast: AuthMessages.SessionRevoked } });
    });

    it('should still sign the user out locally when the sign-out call itself fails', async () => {
      supabaseSpy.signOut.and.rejectWith(new Error('offline'));
      currentUser$.next(user);

      revoked$.next();
      await Promise.resolve();
      await Promise.resolve();

      expect(authStateSpy.setCurrentUser).toHaveBeenCalledWith(null);
      expect(routerSpy.navigate).toHaveBeenCalled();
    });

    it('should ignore a revocation that arrives after the user already logged out', async () => {
      currentUser$.next(user);
      currentUser$.next(null);

      revoked$.next();
      await Promise.resolve();

      expect(supabaseSpy.signOut).not.toHaveBeenCalled();
    });
  });
});
