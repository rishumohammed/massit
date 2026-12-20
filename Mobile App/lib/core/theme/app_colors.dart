import 'package:flutter/material.dart';

/// Centralized Apple-inspired color tokens aligned with Section 8.4.3.
class AppColors {
  const AppColors._();

  // Primary Accent
  static const Color primaryAccent = Color(0xFF2563EB);
  static const Color primaryAccentDark = Color(0xFF3B82F6);

  // Light Mode Surfaces & Text
  static const Color lightBackground = Color(0xFFF5F5F7);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceSecondary = Color(0xFFEFEFF4);
  static const Color lightTextPrimary = Color(0xFF1D1D1F);
  static const Color lightTextSecondary = Color(0xFF6E6E73);
  static const Color lightSeparator = Color(0xFFD2D2D7);

  // Dark Mode Surfaces & Text
  static const Color darkBackground = Color(0xFF000000);
  static const Color darkSurface = Color(0xFF1C1C1E);
  static const Color darkSurfaceSecondary = Color(0xFF2C2C2E);
  static const Color darkTextPrimary = Color(0xFFF5F5F7);
  static const Color darkTextSecondary = Color(0xFF98989D);
  static const Color darkSeparator = Color(0xFF38383A);

  // Semantic Status Colors (paired with icons/labels, never color alone)
  static const Color success = Color(0xFF16A34A);
  static const Color successSoft = Color(0x1A16A34A);
  static const Color warning = Color(0xFFD97706);
  static const Color warningSoft = Color(0x1AD97706);
  static const Color error = Color(0xFFDC2626);
  static const Color errorSoft = Color(0x1ADC2626);
  static const Color info = Color(0xFF2563EB);
  static const Color infoSoft = Color(0x1A2563EB);
}
