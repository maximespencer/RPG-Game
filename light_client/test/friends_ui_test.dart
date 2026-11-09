import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_application_1/features/auth/auth_scope.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/features/friends/friend_request_toast.dart';
import 'package:flutter_application_1/features/friends/friends_models.dart';
import 'package:flutter_application_1/features/friends/friends_scope.dart';
import 'package:flutter_application_1/features/friends/friends_state.dart';
import 'package:flutter_application_1/features/home/home_page.dart';
import 'package:flutter_application_1/l10n/generated/app_localizations.dart';
import 'package:flutter_application_1/shared/network/socket_events.dart';
import 'package:flutter_application_1/shared/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_app_socket.dart';
import 'helpers/fake_auth_service.dart';
import 'helpers/fake_friends.dart';

void main() {
  late FakeAuthService authService;
  late AuthState auth;
  late FakeFriendsApi api;
  late FakeAppSocket socket;
  late FakeFriendProfileChanges profileChanges;
  late FriendsState friends;

  setUp(() async {
    authService = FakeAuthService()..accessToken = 'session-token';
    auth = AuthState(service: authService);
    await auth.login(identifier: 'testName', password: 'password');
    api = FakeFriendsApi();
    socket = FakeAppSocket();
    profileChanges = FakeFriendProfileChanges();
  });

  tearDown(() async {
    friends.dispose();
    auth.dispose();
    await authService.events.close();
  });

  Future<void> start(WidgetTester tester, FriendsSnapshot snapshot) async {
    api.snapshot = snapshot;
    friends = FriendsState(
      auth: auth,
      api: api,
      socket: socket,
      profileChanges: profileChanges,
    );
    await tester.pumpWidget(
      AuthScope(
        state: auth,
        child: FriendsScope(
          state: friends,
          child: MaterialApp(
            theme: AppTheme.dark(),
            locale: const Locale('fr'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: const HomePage(),
            builder: (context, child) => Stack(
              fit: StackFit.expand,
              children: [
                ?child,
                FriendRequestToast(state: friends),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('cancels a sent request from the Requests section', (
    tester,
  ) async {
    await start(
      tester,
      FriendsSnapshot(
        friends: const [],
        incomingRequests: const [],
        outgoingRequests: [aliceRequest],
      ),
    );
    await tester.tap(find.byKey(const ValueKey('friends-button')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Demandes'));
    await tester.pump();
    expect(find.text('Alice'), findsOneWidget);
    await tester.tap(find.text('Annuler la demande'));
    await tester.pump();
    expect(api.lastCancelledRequest, aliceRequest.id);
    expect(find.text('Alice'), findsNothing);
  });

  testWidgets(
    'home uses a top-left icon with only the numbered request badge',
    (tester) async {
      await start(
        tester,
        FriendsSnapshot(
          friends: const [],
          incomingRequests: [aliceRequest],
          outgoingRequests: const [],
        ),
      );

      expect(find.byKey(const ValueKey('friends-button')), findsOneWidget);
      expect(find.byKey(const ValueKey('friends-count-badge')), findsOneWidget);
      expect(find.text('1'), findsOneWidget);

      final icon = tester.widget<IconButton>(
        find.byKey(const ValueKey('friends-button')),
      );
      final decoratedContainer = tester.widget<Container>(
        find
            .ancestor(of: find.byWidget(icon), matching: find.byType(Container))
            .first,
      );
      final decoration = decoratedContainer.decoration! as BoxDecoration;
      expect(decoration.border!.top.color, const Color(0xFF4361EE));

      final scaffoldWidth = tester.getSize(find.byType(Scaffold).first).width;
      final settingsRect = tester.getRect(
        find.byKey(const ValueKey('settings-button')),
      );
      final logoutRect = tester.getRect(
        find.byKey(const ValueKey('logout-button')),
      );
      expect(settingsRect.center.dx, greaterThan(scaffoldWidth / 2));
      expect(logoutRect.right, closeTo(scaffoldWidth - 16, 0.01));
    },
  );

  testWidgets('Friends page exposes requests and search actions', (
    tester,
  ) async {
    api.searchResults = const [
      FriendSearchResult(
        id: 'bob-id',
        username: 'Bob',
        avatar: 'assets/profile-avatars/profile2.webp',
        isOnline: false,
        pendingRelationship: PendingRelationship.none,
      ),
    ];
    await start(
      tester,
      FriendsSnapshot(
        friends: const [bob],
        incomingRequests: [aliceRequest],
        outgoingRequests: const [],
      ),
    );

    await tester.tap(find.byKey(const ValueKey('friends-button')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byKey(const ValueKey('page-header-title')), findsOneWidget);
    expect(
      tester.widget<Text>(find.byKey(const ValueKey('page-header-title'))).data,
      'Amis',
    );
    expect(
      find.byKey(const ValueKey('page-header-account-button')),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('page-header-settings-button')),
      findsOneWidget,
    );
    final friendsTab = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Amis'),
    );
    final tabShape = friendsTab.style?.shape?.resolve(<WidgetState>{});
    expect(tabShape, isA<RoundedRectangleBorder>());
    expect(
      (tabShape! as RoundedRectangleBorder).borderRadius,
      BorderRadius.circular(8),
    );
    expect(find.text('Vos amis'), findsOneWidget);
    expect(find.text('Bob'), findsOneWidget);

    await tester.tap(find.text('Demandes'));
    await tester.pump();
    expect(find.text('Alice'), findsOneWidget);
    final accept = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Accepter'),
    );
    final reject = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Refuser'),
    );
    expect(
      accept.style?.backgroundColor?.resolve(<WidgetState>{}),
      AppTheme.purple,
    );
    expect(
      reject.style?.side?.resolve(<WidgetState>{})?.color,
      const Color(0xFFADADAD),
    );
    await tester.tap(find.text('Accepter'));
    await tester.pump();
    expect(api.acceptCalls, 1);

    await tester.tap(find.text('Recherche'));
    await tester.pump();
    await tester.enterText(
      find.byKey(const ValueKey('friend-search-field')),
      'bo',
    );
    final searchField = tester.widget<TextField>(
      find.byKey(const ValueKey('friend-search-field')),
    );
    expect(searchField.decoration?.labelText, isNull);
    expect(searchField.decoration?.prefixIcon, isNull);
    final searchBorder =
        searchField.decoration?.enabledBorder! as OutlineInputBorder;
    expect(searchBorder.borderSide.color, AppTheme.midBlue);
    expect(searchBorder.borderSide.width, 2);
    await tester.pump(friendSearchDebounce);
    await tester.pump();
    expect(find.text('Bob'), findsOneWidget);
    final add = tester.widget<OutlinedButton>(
      find.widgetWithText(OutlinedButton, 'Ajouter'),
    );
    expect(
      add.style?.backgroundColor?.resolve(<WidgetState>{}),
      AppTheme.purple,
    );
    await tester.tap(find.text('Ajouter'));
    await tester.pump();
    expect(api.sendCalls, 1);
  });

  testWidgets('sender-name toast overlays another route and has no actions', (
    tester,
  ) async {
    await start(tester, FriendsSnapshot.empty);
    final context = tester.element(find.byKey(const ValueKey('logout-button')));
    unawaited(
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => const Scaffold(body: Text('GAME INTERFACE')),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('GAME INTERFACE'), findsOneWidget);

    api.snapshot = FriendsSnapshot(
      friends: const [],
      incomingRequests: [aliceRequest],
      outgoingRequests: const [],
    );
    socket.receive(SocketEvents.friendsChanged, {
      'kind': 'requestReceived',
      'requestId': aliceRequest.id,
    });
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));

    final toast = find.byKey(
      ValueKey('friend-request-toast-${aliceRequest.id}'),
    );
    expect(toast, findsOneWidget);
    expect(
      find.text('Alice vous a envoyé une demande d’amitié.'),
      findsOneWidget,
    );
    final toastText = tester.widget<Text>(
      find.text('Alice vous a envoyé une demande d’amitié.'),
    );
    expect(toastText.style?.decoration, TextDecoration.none);
    expect(
      find.descendant(of: toast, matching: find.byType(ButtonStyleButton)),
      findsNothing,
    );

    await tester.pump(friendRequestToastDuration);
    await tester.pump();
    expect(toast, findsNothing);
  });

  testWidgets('shows a named toast when an offline friend comes online', (
    tester,
  ) async {
    await start(
      tester,
      const FriendsSnapshot(
        friends: [bob],
        incomingRequests: [],
        outgoingRequests: [],
      ),
    );
    api.snapshot = const FriendsSnapshot(
      friends: [
        FriendProfile(
          id: 'bob-id',
          username: 'Bob',
          avatar: 'assets/profile-avatars/profile2.webp',
          isOnline: true,
        ),
      ],
      incomingRequests: [],
      outgoingRequests: [],
    );

    socket.receive(SocketEvents.friendsChanged, {'kind': 'presenceChanged'});
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 450));

    expect(find.text('Bob est maintenant en ligne.'), findsOneWidget);
  });

  testWidgets('names the user who rejected an outgoing request', (
    tester,
  ) async {
    await start(
      tester,
      FriendsSnapshot(
        friends: const [],
        incomingRequests: const [],
        outgoingRequests: [aliceRequest],
      ),
    );
    expect(friends.snapshot!.outgoingRequests.single.profile.username, 'Alice');
    await tester.tap(find.byKey(const ValueKey('friends-button')));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    api.snapshot = FriendsSnapshot.empty;

    socket.receive(SocketEvents.friendsChanged, {
      'kind': 'requestRejected',
      'requestId': aliceRequest.id,
    });
    await tester.pump();
    await tester.pump();

    expect(friends.changeNotice, FriendsChangeKind.requestRejected);
    expect(friends.changeNoticeUsername, 'Alice');
    expect(find.text('Alice a refusé votre demande d’amitié.'), findsOneWidget);
  });
  testWidgets(
    'blocks from the friend menu and unblocks without restoring friendship',
    (tester) async {
      await start(
        tester,
        const FriendsSnapshot(
          friends: [alice],
          incomingRequests: [],
          outgoingRequests: [],
        ),
      );
      await tester.tap(find.byKey(const ValueKey('friends-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.byIcon(Icons.more_horiz));
      await tester.pumpAndSettle();
      expect(find.text('Retirer'), findsOneWidget);
      await tester.tap(find.text('Bloquer'));
      await tester.pumpAndSettle();
      expect(api.blockCalls, 0);
      await tester.tap(find.widgetWithText(OutlinedButton, 'Bloquer'));
      await tester.pumpAndSettle();
      expect(api.blockCalls, 1);
      expect(friends.snapshot!.friends, isEmpty);
      await tester.tap(find.text('Utilisateurs bloqués'));
      await tester.pumpAndSettle();
      expect(find.text('Alice'), findsOneWidget);
      await tester.tap(find.text('Débloquer'));
      await tester.pumpAndSettle();
      expect(api.unblockCalls, 1);
      expect(friends.snapshot!.friends, isEmpty);
      expect(api.sendCalls, 0);
    },
  );
  testWidgets(
    'existing friends found in search use the same remove and block menu',
    (tester) async {
      api.searchResults = [
        FriendSearchResult.fromJson({
          'id': alice.id,
          'username': alice.username,
          'avatar': alice.avatar,
          'isOnline': true,
          'pendingRelationship': 'none',
          'isFriend': true,
        }),
      ];
      await start(
        tester,
        const FriendsSnapshot(
          friends: [alice],
          incomingRequests: [],
          outgoingRequests: [],
        ),
      );
      await tester.tap(find.byKey(const ValueKey('friends-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Recherche'));
      await tester.pump();
      await tester.enterText(
        find.byKey(const ValueKey('friend-search-field')),
        'ali',
      );
      await tester.pump(friendSearchDebounce);
      await tester.pump();
      expect(find.text('Alice'), findsOneWidget);
      expect(find.text('Ajouter'), findsNothing);
      await tester.tap(find.byIcon(Icons.more_horiz));
      await tester.pumpAndSettle();
      expect(find.text('Retirer'), findsOneWidget);
      expect(find.text('Bloquer'), findsOneWidget);
      await tester.tap(find.text('Retirer'));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(OutlinedButton, 'Confirmer'));
      await tester.pumpAndSettle();
      expect(api.removeCalls, 1);
      expect(api.sendCalls, 0);
    },
  );
  testWidgets(
    'blocked users found in search offer Unblock instead of friendship actions',
    (tester) async {
      api.searchResults = [
        FriendSearchResult.fromJson({
          'id': alice.id,
          'username': alice.username,
          'avatar': alice.avatar,
          'isOnline': false,
          'pendingRelationship': 'none',
          'isBlocked': true,
        }),
      ];
      api.blockedUsers = const [alice];
      await start(tester, FriendsSnapshot.empty);
      await tester.tap(find.byKey(const ValueKey('friends-button')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Recherche'));
      await tester.pump();
      await tester.enterText(
        find.byKey(const ValueKey('friend-search-field')),
        'ali',
      );
      await tester.pump(friendSearchDebounce);
      await tester.pump();
      expect(find.text('Alice'), findsOneWidget);
      expect(find.text('Ajouter'), findsNothing);
      expect(find.text('Bloquer'), findsNothing);
      expect(find.byIcon(Icons.more_horiz), findsNothing);
      await tester.tap(find.text('Débloquer'));
      await tester.pumpAndSettle();
      expect(api.unblockCalls, 1);
      expect(api.sendCalls, 0);
    },
  );
}
