import 'package:flutter/material.dart';

/// Editorial reader color palette optimized for long-form regulatory text.
class AppColors {
  const AppColors._();

  // Primary Accent
  static const Color primaryAccent = Color(0xFF1D4ED8);
  static const Color primaryAccentDark = Color(0xFF60A5FA);

  // Light Mode Surfaces & Text (warm paper feel for comfortable reading)
  static const Color lightBackground = Color(0xFFF6F5F1);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceSecondary = Color(0xFFECEAE2);
  static const Color lightTextPrimary = Color(0xFF18181B);
  static const Color lightTextSecondary = Color(0xFF52525B);
  static const Color lightSeparator = Color(0xFFD4D4D8);

  // Dark Mode Surfaces & Text
  static const Color darkBackground = Color(0xFF111216);
  static const Color darkSurface = Color(0xFF1A1C22);
  static const Color darkSurfaceSecondary = Color(0xFF272A33);
  static const Color darkTextPrimary = Color(0xFFF4F4F5);
  static const Color darkTextSecondary = Color(0xFFA1A1AA);
  static const Color darkSeparator = Color(0xFF333642);

  // Search Match Highlights
  static const Color highlightFillLight = Color(0xFFFEF08A);
  static const Color highlightActiveLight = Color(0xFFFACC15);
  static const Color highlightFillDark = Color(0xFF713F12);
  static const Color highlightActiveDark = Color(0xFFA16207);

  // Semantic Status Colors
  static const Color success = Color(0xFF15803D);
  static const Color successSoft = Color(0x1A15803D);
  static const Color warning = Color(0xFFB45309);
  static const Color warningSoft = Color(0x1AB45309);
  static const Color error = Color(0xFFDC2626);
  static const Color errorSoft = Color(0x1ADC2626);
  static const Color info = Color(0xFF1D4ED8);
  static const Color infoSoft = Color(0x1A1D4ED8);
}

