import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import 'app_palette.dart';

/// The predefined themes a user can choose from (`profiles.theme`).
enum AppThemeOption {
  dark('dark'),
  light('light');

  const AppThemeOption(this.value);

  /// The exact string stored in `profiles.theme`.
  final String value;

  static AppThemeOption fromValue(String? value) => switch (value) {
    'light' => AppThemeOption.light,
    _ => AppThemeOption.dark,
  };
}

abstract final class AppTheme {
  // Legacy dark-theme and gameplay colors. Theme-aware interface components
  // use AppPalette so orbital commands can have their own materials.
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

    final base = ThemeData(
      brightness: brightness,
      extensions: [palette],
      colorScheme: scheme.copyWith(
        primary: accent,
        secondary: accentCool,
        surface: palette.surface,
      ),
      scaffoldBackgroundColor: palette.background,
      // Space Mono, the heavy client's text font (--font-text).
      fontFamily: GoogleFonts.spaceMono().fontFamily,
      // Material's seed-generated onSurface/onSurfaceVariant defaults aren't
      // guaranteed to read well against our own background/glass colors —
      // pin icons and unstyled text to the palette directly instead of
      // leaving them to that derived contrast (the settings/logout icons
      // and a few default-colored labels were nearly invisible in light
      // mode before this).
      iconTheme: IconThemeData(color: palette.onBackground),
      textTheme: GoogleFonts.spaceMonoTextTheme(
        ThemeData(brightness: brightness).textTheme,
      ).apply(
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
    if (!palette.isOrbital) return base;

    final outline = OutlineInputBorder(
      borderRadius: BorderRadius.circular(6),
      borderSide: BorderSide(color: palette.glassBorder),
    );
    return base.copyWith(
      colorScheme: scheme.copyWith(
        primary: palette.primary,
        onPrimary: palette.onAction,
        secondary: palette.actionStrong,
        onSecondary: palette.onAction,
        tertiary: palette.solar,
        onTertiary: palette.onBackground,
        surface: palette.surface,
        onSurface: palette.onBackground,
        onSurfaceVariant: palette.onBackgroundMuted,
        outline: palette.outline,
        error: const Color(0xFF9E3549),
        onError: Colors.white,
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: palette.surface,
        foregroundColor: palette.onBackground,
        elevation: 0,
      ),
      dividerColor: palette.glassBorder,
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: palette.surfaceBright,
        hintStyle: TextStyle(color: palette.onBackgroundMuted),
        labelStyle: TextStyle(color: palette.onBackgroundMuted),
        border: outline,
        enabledBorder: outline,
        focusedBorder: outline.copyWith(
          borderSide: BorderSide(color: palette.primary, width: 2),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: palette.action,
          foregroundColor: palette.onAction,
          disabledBackgroundColor: palette.surfaceBright,
          disabledForegroundColor: palette.onBackgroundMuted,
          minimumSize: const Size.fromHeight(52),
          side: BorderSide(color: palette.outline),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(6)),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(foregroundColor: palette.primary),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: palette.primary,
          side: BorderSide(color: palette.outline),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: palette.surface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: BorderSide(color: palette.glassBorder, width: 2),
        ),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: palette.surface,
        textStyle: TextStyle(color: palette.onBackground),
      ),
    );
  }
}
