import 'package:flutter/material.dart';

/// The colors that actually change between the predefined themes: whatever
/// sits directly against the scaffold/space background (text, the starfield
/// wash, "glass" panel chrome). Branded accent fills (buttons, badges, chat
/// bubbles, map/game cards) stay the same literal colors in both themes —
/// see [AppTheme] — since they're self-contained chrome, not background
/// contrast-dependent.
@immutable
class AppPalette extends ThemeExtension<AppPalette> {
  const AppPalette({
    required this.background,
    required this.scaffoldOverlay,
    required this.glassBase,
    required this.glassBorder,
    required this.onBackground,
    required this.onBackgroundMuted,
    required this.footerAccent,
    required this.footerAccentAlt,
    required this.surface,
    required this.surfaceBright,
  });

  /// `Scaffold.scaffoldBackgroundColor`.
  final Color background;

  /// Tint painted over the space-background gif in [SpaceBackground].
  final Color scaffoldOverlay;

  /// Base color for translucent "glass" panels (chat drawer, page header,
  /// side panels); callers apply their own alpha with `.withValues(alpha:)`.
  final Color glassBase;

  /// Border color for the same glass panels.
  final Color glassBorder;

  /// Primary text/icon color sitting directly on the background or a glass
  /// panel (not on a fixed-color brand fill, which keeps its own contrast).
  final Color onBackground;

  /// Secondary/muted text in the same context as [onBackground].
  final Color onBackgroundMuted;

  /// The home page footer's alternating accent colors for member names
  /// (even/odd index) — both sit directly on the background, unlike
  /// [AppTheme.purple]/[AppTheme.midBlue], which are used as fills.
  final Color footerAccent;
  final Color footerAccentAlt;

  final Color surface;
  final Color surfaceBright;

  static const dark = AppPalette(
    background: Color(0xFF081116),
    scaffoldOverlay: Color(0x4D000000),
    glassBase: Color(0xFF141428),
    glassBorder: Color(0xFF6B6B69),
    onBackground: Colors.white,
    onBackgroundMuted: Colors.white70,
    footerAccent: Color(0xFFBEC5FF),
    footerAccentAlt: Color(0xFF7209B7),
    surface: Color(0xFF10232A),
    surfaceBright: Color(0xFF17343B),
  );

  static const light = AppPalette(
    background: Color(0xFFEFF2F8),
    // Same alpha magnitude as the dark overlay (0x4D) so the starfield/ship
    // stay as visible as they do in dark mode, just lightened rather than
    // washed out.
    scaffoldOverlay: Color(0x4DEFF2F8),
    glassBase: Colors.white,
    glassBorder: Color(0xFFB9C0CC),
    // Near-black rather than a soft navy: text/icons kept reading as "pale"
    // on the light background at lighter values.
    onBackground: Color(0xFF070C18),
    // A solid dark slate instead of an alpha-blended tint, so muted text
    // stays legible instead of fading toward the background.
    onBackgroundMuted: Color(0xFF3C4A66),
    // A deep, strongly saturated blue — the paler midBlue read as washed out
    // against the light background (e.g. "Maxime Spencer" in the footer).
    footerAccent: Color(0xFF13348F),
    // AppTheme.purple (0xFF7209B7) is still too light directly on the
    // background; darken it for the same footer role.
    footerAccentAlt: Color(0xFF4A0877),
    surface: Color(0xFFF5F7FB),
    surfaceBright: Color(0xFFE7EBF3),
  );

  static AppPalette of(BuildContext context) =>
      Theme.of(context).extension<AppPalette>() ?? dark;

  @override
  AppPalette copyWith({
    Color? background,
    Color? scaffoldOverlay,
    Color? glassBase,
    Color? glassBorder,
    Color? onBackground,
    Color? onBackgroundMuted,
    Color? footerAccent,
    Color? footerAccentAlt,
    Color? surface,
    Color? surfaceBright,
  }) => AppPalette(
    background: background ?? this.background,
    scaffoldOverlay: scaffoldOverlay ?? this.scaffoldOverlay,
    glassBase: glassBase ?? this.glassBase,
    glassBorder: glassBorder ?? this.glassBorder,
    onBackground: onBackground ?? this.onBackground,
    onBackgroundMuted: onBackgroundMuted ?? this.onBackgroundMuted,
    footerAccent: footerAccent ?? this.footerAccent,
    footerAccentAlt: footerAccentAlt ?? this.footerAccentAlt,
    surface: surface ?? this.surface,
    surfaceBright: surfaceBright ?? this.surfaceBright,
  );

  @override
  AppPalette lerp(ThemeExtension<AppPalette>? other, double t) {
    if (other is! AppPalette) return this;
    return AppPalette(
      background: Color.lerp(background, other.background, t)!,
      scaffoldOverlay: Color.lerp(scaffoldOverlay, other.scaffoldOverlay, t)!,
      glassBase: Color.lerp(glassBase, other.glassBase, t)!,
      glassBorder: Color.lerp(glassBorder, other.glassBorder, t)!,
      onBackground: Color.lerp(onBackground, other.onBackground, t)!,
      onBackgroundMuted: Color.lerp(
        onBackgroundMuted,
        other.onBackgroundMuted,
        t,
      )!,
      footerAccent: Color.lerp(footerAccent, other.footerAccent, t)!,
      footerAccentAlt: Color.lerp(footerAccentAlt, other.footerAccentAlt, t)!,
      surface: Color.lerp(surface, other.surface, t)!,
      surfaceBright: Color.lerp(surfaceBright, other.surfaceBright, t)!,
    );
  }
}
