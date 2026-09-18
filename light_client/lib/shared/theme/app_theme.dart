import 'package:flutter/material.dart';

abstract final class AppTheme {
  static const background = Color(0xFF081116);
  static const white = Color(0xFFFFFFFF);
  static const darkBlue = Color(0xFF3A0CA3);
  static const midBlue = Color(0xFF4361EE);
  static const lightBlue = Color(0xFFBEC5FF);
  static const purple = Color(0xFF7209B7);
  static const surface = Color(0xFF10232A);
  static const surfaceBright = Color(0xFF17343B);
  static const accent = Color(0xFFF3B562);
  static const accentCool = Color(0xFF7DD3C7);
  static const textMuted = Color(0xFFA7B8B8);

  static ThemeData dark() {
    final scheme = ColorScheme.fromSeed(
      seedColor: accent,
      brightness: Brightness.dark,
      surface: surface,
    );

    return ThemeData(
      brightness: Brightness.dark,
      colorScheme: scheme.copyWith(
        primary: accent,
        secondary: accentCool,
        surface: surface,
      ),
      scaffoldBackgroundColor: background,
      fontFamily: 'monospace',
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        foregroundColor: Colors.white,
        elevation: 0,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: surface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide.none,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: background,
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
