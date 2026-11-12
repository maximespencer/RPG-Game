import 'dart:async';

import 'package:flutter/material.dart';

import '../features/auth/auth_scope.dart';
import '../features/auth/auth_service.dart';
import '../features/auth/auth_state.dart';
import '../features/auth/login_page.dart';
import '../features/auth/password_reset/forgot_password_page.dart';
import '../features/auth/welcome_page.dart';
import '../features/auth/signup_page.dart';
import '../features/chat/chat_shell.dart';
import '../features/chat/general_chat_session.dart';
import '../features/friends/friend_request_toast.dart';
import '../features/friends/block_entry_warning.dart';
import '../features/friends/friends_scope.dart';
import '../features/friends/friends_state.dart';
import '../features/tutorial/tutorial_controller.dart';
import '../features/tutorial/tutorial_overlay.dart';
import '../features/wallet/wallet_scope.dart';
import '../features/wallet/wallet_state.dart';
import '../l10n/generated/app_localizations.dart';
import '../shared/background/session_keep_alive.dart';
import '../shared/locale/app_locale.dart';
import '../shared/locale/app_locale_scope.dart';
import '../shared/network/app_socket.dart';
import '../features/home/home_page.dart';
import '../shared/theme/app_theme.dart';

class InvasionApp extends StatefulWidget {
  const InvasionApp({
    this.authState,
    this.chatSocket,
    this.appLocale,
    this.friendsState,
    this.walletState,
    this.keepAlive = const NoSessionKeepAlive(),
    this.tutorialPages = defaultTutorialPage,
    super.key,
  });

  /// An injected state belongs to its caller; production owns a single state.
  final AuthState? authState;
  final AppSocket? chatSocket;

  final AppLocale? appLocale;
  final FriendsState? friendsState;
  final WalletState? walletState;

  /// Held for as long as the user is signed in (see SessionKeepAlive).
  final SessionKeepAlive keepAlive;

  /// The real screens the tutorial opens; tests swap out the ones that reach
  /// the network.
  final TutorialPageBuilder tutorialPages;

  @override
  State<InvasionApp> createState() => _InvasionAppState();
}

class _InvasionAppState extends State<InvasionApp> with WidgetsBindingObserver {
  late final AuthState _auth;
  AuthService? _ownedService;
  late final GeneralChatSession _chat;
  late final FriendsState _friends;
  late final WalletState _wallet;
  late final AppLocale _appLocale;
  late final TutorialController _tutorial;
  bool _keepingAlive = false;

  // A fresh navigator per session (see the MaterialApp's key): reusing one
  // GlobalKey would carry the old session's routes over.
  GlobalKey<NavigatorState> _navigatorKey = GlobalKey();
  int _navigatorRevision = 0;

  @override
  void initState() {
    super.initState();
    _auth =
        widget.authState ?? AuthState(service: _ownedService = AuthService());
    _appLocale = widget.appLocale ?? AppLocale();
    _chat = GeneralChatSession(auth: _auth, socket: widget.chatSocket);
    _friends =
        widget.friendsState ??
        FriendsState(auth: _auth, socket: widget.chatSocket);
    _wallet =
        widget.walletState ??
        WalletState(auth: _auth, socket: widget.chatSocket);
    _tutorial = TutorialController(
      auth: _auth,
      navigator: () => _navigatorKey.currentState,
      pageFor: widget.tutorialPages,
    );
    _auth.addListener(_syncKeepAlive);
    _auth.addListener(_syncLocaleFromAccount);
    WidgetsBinding.instance.addObserver(this);
  }

  // Started from login, while the app is in the foreground: Android 12+ refuses
  // to start a foreground service from the background.
  void _syncKeepAlive() {
    final signedIn = _auth.isAuthenticated;
    if (signedIn == _keepingAlive) return;
    _keepingAlive = signedIn;
    unawaited(signedIn ? widget.keepAlive.start() : widget.keepAlive.stop());
  }

  void _syncLocaleFromAccount() {
    final profile = _auth.user;
    if (profile == null) return;
    // The account's language always wins, even over a choice made pre-auth.
    unawaited(
      _appLocale.adoptAccountOption(
        AppLanguageOption.fromValue(profile.language),
      ),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Inactive, hidden and paused only mean that the app is temporarily in the
    // background. Keep the authenticated session alive so returning to the app
    // does not require another login: SessionKeepAlive stops Android from
    // freezing the sockets meanwhile. Detached means the Flutter view is being
    // destroyed, so its session can be cleaned up.
    if (state == AppLifecycleState.detached &&
        (_auth.isAuthenticated || _auth.status == AuthStatus.authenticating)) {
      unawaited(_auth.logout());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _auth.removeListener(_syncKeepAlive);
    _auth.removeListener(_syncLocaleFromAccount);
    if (_keepingAlive) unawaited(widget.keepAlive.stop());
    _chat.dispose();
    _tutorial.dispose();
    if (widget.friendsState == null) _friends.dispose();
    if (widget.walletState == null) _wallet.dispose();
    if (widget.authState == null) _auth.dispose();
    if (widget.appLocale == null) _appLocale.dispose();
    _ownedService?.dispose();
    super.dispose();
  }

  GlobalKey<NavigatorState> _navigatorFor(int revision) {
    if (revision != _navigatorRevision) {
      _navigatorRevision = revision;
      _navigatorKey = GlobalKey();
    }
    return _navigatorKey;
  }

  @override
  Widget build(BuildContext context) {
    return AppLocaleScope(
      locale: _appLocale,
      child: AuthScope(
        state: _auth,
        child: FriendsScope(
          state: _friends,
          child: WalletScope(
            state: _wallet,
            child: TutorialScope(
              controller: _tutorial,
              child: ListenableBuilder(
                listenable: Listenable.merge([_auth, _appLocale]),
                builder: (context, _) => MaterialApp(
                  // Drop every pushed route and dialog when access changes.
                  // Merely replacing `home` would leave authenticated pages in
                  // the back stack.
                  key: ValueKey(_auth.sessionRevision),
                  navigatorKey: _navigatorFor(_auth.sessionRevision),
                  title: 'Invasion',
                  debugShowCheckedModeBanner: false,
                  theme: AppTheme.themeFor(_auth.user?.theme),
                  locale: _appLocale.locale,
                  localizationsDelegates:
                      AppLocalizations.localizationsDelegates,
                  supportedLocales: AppLocalizations.supportedLocales,
                  initialRoute: '/',
                  home: _auth.isAuthenticated
                      ? const HomePage()
                      : const WelcomePage(),
                  routes: _auth.isAuthenticated
                      ? const {}
                      : {
                          '/login': (_) => const LoginPage(),
                          '/signup': (_) => const SignupPage(),
                          '/forgot-password': (_) => const ForgotPasswordPage(),
                        },
                  builder: (context, child) => Overlay.wrap(
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        ?child,
                        if (_auth.isAuthenticated)
                          ChatShell(session: _chat, socket: widget.chatSocket),
                        if (_auth.isAuthenticated)
                          FriendRequestToast(state: _friends),
                        // Last: over the chat drawer, which it points at too.
                        if (_auth.isAuthenticated) const TutorialOverlay(),
                        if (_auth.isAuthenticated)
                          BlockEntryWarning(
                            onCancelPreJoin: () {
                              _navigatorKey.currentState?.maybePop();
                            },
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
