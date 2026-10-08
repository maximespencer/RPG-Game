import 'package:flutter/material.dart';

import 'app_palette.dart';

/// The predefined themes a user can choose from (`profiles.theme`).
enum AppThemeOption {
  dark('dark'),
  light('light');

  const AppThemeOption(this.value);

  /// The exact string stored in `profiles.theme`.
  final String value;

  /// French label shown in the theme picker.
  String get label => switch (this) {
    AppThemeOption.dark => 'Sombre',
    AppThemeOption.light => 'Clair',
  };

  static AppThemeOption fromValue(String? value) => switch (value) {
    'light' => AppThemeOption.light,
    _ => AppThemeOption.dark,
  };
}

abstract final class AppTheme {
  // Branded accent colors: self-contained fills/borders (buttons, badges,
  // chat bubbles, map/game cards) that read fine on either theme, so they
  // stay identical in both — only what sits directly on the background
  // changes (see AppPalette).
  static const white = Color(0xFFFFFFFF);
  static const darkBlue = Color(0xFF3A0CA3);
  static const midBlue = Color(0xFF4361EE);
  static const lightBlue = Color(0xFFBEC5FF);
  static const purple = Color(0xFF7209B7);
  static const surfaceBright = Color(0xFF17343B);
  static const accent = Color(0xFFF3B562);
  static const accentCool = Color(0xFF7DD3C7);
  static const textMuted = Color(0xFFA7B8B8);

  /// Text/icon color on top of the (theme-invariant) [accent] fill.
  static const onAccent = Color(0xFF1C1200);

  static ThemeData themeFor(String? theme) =>
      switch (AppThemeOption.fromValue(theme)) {
        AppThemeOption.dark => dark(),
        AppThemeOption.light => light(),
      };

  static ThemeData dark() => _themeData(AppPalette.dark, Brightness.dark);

  static ThemeData light() => _themeData(AppPalette.light, Brightness.light);

  static ThemeData _themeData(AppPalette palette, Brightness brightness) {
    final scheme = ColorScheme.fromSeed(
      seedColor: accent,
      brightness: brightness,
      surface: palette.surface,
    );

    return ThemeData(
      brightness: brightness,
      extensions: [palette],
      colorScheme: scheme.copyWith(
        primary: accent,
        secondary: accentCool,
        surface: palette.surface,
      ),
      scaffoldBackgroundColor: palette.background,
      fontFamily: 'monospace',
      // Material's seed-generated onSurface/onSurfaceVariant defaults aren't
      // guaranteed to read well against our own background/glass colors —
      // pin icons and unstyled text to the palette directly instead of
      // leaving them to that derived contrast (the settings/logout icons
      // and a few default-colored labels were nearly invisible in light
      // mode before this).
      iconTheme: IconThemeData(color: palette.onBackground),
      textTheme: ThemeData(brightness: brightness).textTheme.apply(
        bodyColor: palette.onBackground,
        displayColor: palette.onBackground,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        elevation: 0,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: palette.surface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide.none,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: onAccent,
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          textStyle: const TextStyle(
            fontWeight: FontWeight.bold,
            letterSpacing: 0,
          ),
        ),
      ),
    );
  }
}
