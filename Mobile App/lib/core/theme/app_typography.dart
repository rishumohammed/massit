import 'package:flutter/material.dart';

/// Typography tokens with Malayalam-safe font fallback (Section 8.4.4).
class AppTypography {
  const AppTypography._();

  /// Uses native platform font first and falls back to Noto Sans Malayalam
  /// for Malayalam glyphs so legal/regulatory text remains legible.
  static const List<String> fontFallbacks = <String>[
    'Noto Sans Malayalam',
    'NotoSansMalayalam',
    'Roboto',
    'SF Pro Text',
  ];

  static TextTheme buildTextTheme({
    required Color primaryText,
    required Color secondaryText,
  }) {
    return TextTheme(
      displaySmall: TextStyle(
        fontSize: 28,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.5,
        height: 1.25,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      headlineMedium: TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.3,
        height: 1.3,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      titleLarge: TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.2,
        height: 1.35,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        height: 1.4,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      bodyLarge: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w400,
        height: 1.55,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      bodyMedium: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        height: 1.5,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      bodySmall: TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        height: 1.4,
        color: secondaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      labelLarge: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w600,
        height: 1.25,
        color: primaryText,
        fontFamilyFallback: fontFallbacks,
      ),
      labelMedium: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w500,
        height: 1.25,
        color: secondaryText,
        fontFamilyFallback: fontFallbacks,
      ),
    );
  }
}
