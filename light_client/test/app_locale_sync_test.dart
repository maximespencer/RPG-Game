import 'package:flutter_application_1/app/app.dart';
import 'package:flutter_application_1/features/auth/auth_state.dart';
import 'package:flutter_application_1/shared/locale/app_locale.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences_platform_interface/in_memory_shared_preferences_async.dart';
import 'package:shared_preferences_platform_interface/shared_preferences_async_platform_interface.dart';

import 'helpers/fake_auth_service.dart';

void main() {
  late FakeAuthService service;
  late AuthState auth;
  late AppLocale appLocale;
  setUp(() {
    service = FakeAuthService();
    auth = AuthState(service: service);
    appLocale = AppLocale();
    final previousPlatform = SharedPreferencesAsyncPlatform.instance;
    SharedPreferencesAsyncPlatform.instance =
        InMemorySharedPreferencesAsync.empty();
    addTearDown(
      () => SharedPreferencesAsyncPlatform.instance = previousPlatform,
    );
    addTearDown(service.events.close);
    addTearDown(auth.dispose);
    addTearDown(appLocale.dispose);
  });

  Future<void> loginAs(WidgetTester tester, String language) async {
    service.onLogin = () async => testProfile.copyWith(language: language);
    await auth.login(identifier: 'testName', password: 'password');
    await tester.pumpAndSettle();
  }

  testWidgets(
    'login applies the account language over one picked before signing in',
    (tester) async {
      await tester.pumpWidget(
        InvasionApp(authState: auth, appLocale: appLocale),
      );
      await appLocale.setOption(AppLanguageOption.english);

      await loginAs(tester, 'fr');

      expect(appLocale.option, AppLanguageOption.french);
      expect(service.lastLanguage, isNull);
    },
  );

  testWidgets('login applies the account language when none was picked', (
    tester,
  ) async {
    await tester.pumpWidget(InvasionApp(authState: auth, appLocale: appLocale));

    await loginAs(tester, 'en');

    expect(appLocale.option, AppLanguageOption.english);
    expect(service.lastLanguage, isNull);
  });
}
