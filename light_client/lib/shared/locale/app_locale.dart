import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The predefined languages a user can choose from. Mirrors [AppThemeOption]:
/// a short enum with the exact string persisted (locally, and on the account
/// once signed in — `profiles.language`).
enum AppLanguageOption {
  french('fr'),
  english('en');

  const AppLanguageOption(this.value);

  final String value;

  Locale get locale => Locale(value);

  static AppLanguageOption fromValue(String? value) => switch (value) {
    'en' => AppLanguageOption.english,
    _ => AppLanguageOption.french,
  };
}

/// The app's current language, independent of authentication: unlike the
/// theme, a language must be choosable "dès le lancement de l'application,
/// même avant une authentification" (spec), so this holds a device-local
/// choice (SharedPreferences) rather than living only on the account.
///
/// Once signed in, the account's `profiles.language` becomes the source of
/// truth (AuthState adopts it on login, mirroring the theme's cross-client
/// sync) and a later change is persisted both locally and on the account —
/// see AuthState.updateLanguage and SettingsPage.
class AppLocale extends ChangeNotifier {
  AppLocale({SharedPreferencesAsync? preferences})
    : _injectedPreferences = preferences;

  static const _prefsKey = 'app_language';

  final SharedPreferencesAsync? _injectedPreferences;
  // Lazy: the platform plugin isn't registered in a plain widget test, and
  // most tests construct InvasionApp (so an owned AppLocale) without ever
  // changing the language - touching the platform channel only when load()
  // or setOption() is actually called keeps those tests working untouched.
  SharedPreferencesAsync? _ownedPreferences;
  SharedPreferencesAsync get _preferences =>
      _injectedPreferences ?? (_ownedPreferences ??= SharedPreferencesAsync());
  AppLanguageOption _option = AppLanguageOption.french;

  // Set by setOption (an explicit, interactive user choice) and cleared by
  // markSynced once that choice has been reconciled with an account — either
  // pushed to it on login, or consumed in place of the account's own value.
  // Without this, logging in right after picking a language pre-auth would
  // get silently overwritten by the account's still-default value.
  bool _hasUnsyncedChoice = false;

  AppLanguageOption get option => _option;
  Locale get locale => _option.locale;
  bool get hasUnsyncedChoice => _hasUnsyncedChoice;

  /// Reads the device's last choice, if any. Call once at startup, before
  /// runApp — the French default would otherwise flash briefly for a user
  /// who picked English on a previous launch.
  Future<void> load() async {
    final stored = await _preferences.getString(_prefsKey);
    if (stored != null) _option = AppLanguageOption.fromValue(stored);
  }

  /// Applies immediately and persists locally. The caller is responsible for
  /// also syncing to the account when one is signed in
  /// (AuthState.updateLanguage) — this class has no notion of auth.
  Future<void> setOption(AppLanguageOption option) async {
    _hasUnsyncedChoice = true;
    await _apply(option);
  }

  /// Adopts a value loaded from the signed-in account, as opposed to a fresh
  /// interactive pick — does not mark the choice as unsynced.
  Future<void> adoptAccountOption(AppLanguageOption option) async {
    await _apply(option);
  }

  /// Call once an unsynced choice has been reconciled with the account
  /// (pushed to it, or deliberately discarded in favor of its own value).
  void markSynced() => _hasUnsyncedChoice = false;

  Future<void> _apply(AppLanguageOption option) async {
    if (_option == option) return;
    _option = option;
    notifyListeners();
    await _preferences.setString(_prefsKey, option.value);
  }
}
