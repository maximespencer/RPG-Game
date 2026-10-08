import 'dart:async';

import 'package:flutter/material.dart';

import '../features/auth/auth_scope.dart';
import '../features/auth/auth_service.dart';
import '../features/auth/auth_state.dart';
import '../features/auth/login_page.dart';
import '../features/auth/welcome_page.dart';
import '../features/auth/signup_page.dart';
import '../features/chat/chat_shell.dart';
import '../features/chat/general_chat_session.dart';
import '../shared/background/session_keep_alive.dart';
import '../shared/network/app_socket.dart';
import '../features/home/home_page.dart';
import '../shared/theme/app_theme.dart';

class InvasionApp extends StatefulWidget {
  const InvasionApp({
    this.authState,
    this.chatSocket,
    this.keepAlive = const NoSessionKeepAlive(),
    super.key,
  });

  /// An injected state belongs to its caller; production owns a single state.
  final AuthState? authState;
  final AppSocket? chatSocket;

  /// Held for as long as the user is signed in (see SessionKeepAlive).
  final SessionKeepAlive keepAlive;

  @override
  State<InvasionApp> createState() => _InvasionAppState();
}

class _InvasionAppState extends State<InvasionApp> with WidgetsBindingObserver {
  late final AuthState _auth;
  AuthService? _ownedService;
  late final GeneralChatSession _chat;
  bool _keepingAlive = false;

  @override
  void initState() {
    super.initState();
    _auth =
        widget.authState ?? AuthState(service: _ownedService = AuthService());
    _chat = GeneralChatSession(auth: _auth, socket: widget.chatSocket);
    _auth.addListener(_syncKeepAlive);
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
    if (_keepingAlive) unawaited(widget.keepAlive.stop());
    _chat.dispose();
    if (widget.authState == null) _auth.dispose();
    _ownedService?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AuthScope(
      state: _auth,
      child: ListenableBuilder(
        listenable: _auth,
        builder: (context, _) => MaterialApp(
          // Drop every pushed route and dialog when access changes. Merely
          // replacing `home` would leave authenticated pages in the back stack.
          key: ValueKey(_auth.sessionRevision),
          title: 'Invasion',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.themeFor(_auth.user?.theme),
          initialRoute: '/',
          home: _auth.isAuthenticated ? const HomePage() : const WelcomePage(),
          routes: _auth.isAuthenticated
              ? const {}
              : {
                  '/login': (_) => const LoginPage(),
                  '/signup': (_) => const SignupPage(),
                },
          builder: (context, child) => Overlay.wrap(
            child: Stack(
              fit: StackFit.expand,
              children: [
                ?child,
                if (_auth.isAuthenticated) ChatShell(session: _chat),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
