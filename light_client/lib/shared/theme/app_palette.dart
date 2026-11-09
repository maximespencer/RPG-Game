import 'package:flutter/material.dart';

/// Semantic colors for the existing dark theme and Aurore orbitale (`light`).
/// Keep the orbital values aligned with heavy_client/src/styles/_orbital-theme.scss.
@immutable
class AppPalette extends ThemeExtension<AppPalette> {
  const AppPalette({
    this.isOrbital = false,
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
    required this.primary,
    required this.action,
    required this.actionStrong,
    required this.onAction,
    required this.energy,
    required this.solar,
    required this.outline,
    required this.shadow,
  });

  final bool isOrbital;
  final Color background;
  final Color scaffoldOverlay;
  final Color glassBase;
  final Color glassBorder;
  final Color onBackground;
  final Color onBackgroundMuted;
  final Color footerAccent;
  final Color footerAccentAlt;
  final Color surface;
  final Color surfaceBright;
  final Color primary;
  final Color action;
  final Color actionStrong;
  final Color onAction;
  final Color energy;
  final Color solar;
  final Color outline;
  final Color shadow;

  // Orbital panels must stay readable above the decorative grid and planet.
  // Dark panels retain their original translucency.
  Color panelFill([double alpha = 0.6]) =>
      glassBase.withValues(alpha: isOrbital ? 0.96 : alpha);

  Color panelStroke([double alpha = 0.4]) =>
      glassBorder.withValues(alpha: isOrbital ? 1 : alpha);

  static const dark = AppPalette(
    background: Color(0xFF081116),
    scaffoldOverlay: Color(0x4D000000),
    glassBase: Color(0xFF141428),
    glassBorder: Color(0xFF6B6B69),
    onBackground: Color(0xFFFFFFFF),
    onBackgroundMuted: Color(0xB3FFFFFF),
    footerAccent: Color(0xFFBEC5FF),
    footerAccentAlt: Color(0xFF7209B7),
    surface: Color(0xFF10232A),
    surfaceBright: Color(0xFF17343B),
    primary: Color(0xFF4361EE),
    action: Color(0xFF7209B7),
    actionStrong: Color(0xFF3A0CA3),
    onAction: Color(0xFFFFFFFF),
    energy: Color(0xFF7DD3C7),
    solar: Color(0xFFF3B562),
    outline: Color(0xFF000000),
    shadow: Color(0x99000000),
  );

  static const light = AppPalette(
    isOrbital: true,
    background: Color(0xFFEAF2F5),
    scaffoldOverlay: Color(0x00000000),
    glassBase: Color(0xFFF6F1E7),
    glassBorder: Color(0xFF6D919B),
    onBackground: Color(0xFF142D45),
    onBackgroundMuted: Color(0xFF435E70),
    footerAccent: Color(0xFF1B607A),
    footerAccentAlt: Color(0xFF70482B),
    surface: Color(0xFFF6F1E7),
    surfaceBright: Color(0xFFDCEBEF),
    primary: Color(0xFF1B607A),
    action: Color(0xFF1B607A),
    actionStrong: Color(0xFF123F54),
    onAction: Color(0xFFFFFFFF),
    energy: Color(0xFF32C1C8),
    solar: Color(0xFFE3A64B),
    outline: Color(0xFF4C7783),
    shadow: Color(0x2E142D45),
  );

  static AppPalette of(BuildContext context) =>
      Theme.of(context).extension<AppPalette>() ?? dark;

  @override
  AppPalette copyWith({
    bool? isOrbital,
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
    Color? primary,
    Color? action,
    Color? actionStrong,
    Color? onAction,
    Color? energy,
    Color? solar,
    Color? outline,
    Color? shadow,
  }) => AppPalette(
    isOrbital: isOrbital ?? this.isOrbital,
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
    primary: primary ?? this.primary,
    action: action ?? this.action,
    actionStrong: actionStrong ?? this.actionStrong,
    onAction: onAction ?? this.onAction,
    energy: energy ?? this.energy,
    solar: solar ?? this.solar,
    outline: outline ?? this.outline,
    shadow: shadow ?? this.shadow,
  );

  @override
  AppPalette lerp(ThemeExtension<AppPalette>? other, double t) {
    if (other is! AppPalette) return this;
    return AppPalette(
      isOrbital: t < 0.5 ? isOrbital : other.isOrbital,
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
      primary: Color.lerp(primary, other.primary, t)!,
      action: Color.lerp(action, other.action, t)!,
      actionStrong: Color.lerp(actionStrong, other.actionStrong, t)!,
      onAction: Color.lerp(onAction, other.onAction, t)!,
      energy: Color.lerp(energy, other.energy, t)!,
      solar: Color.lerp(solar, other.solar, t)!,
      outline: Color.lerp(outline, other.outline, t)!,
      shadow: Color.lerp(shadow, other.shadow, t)!,
    );
  }
}
