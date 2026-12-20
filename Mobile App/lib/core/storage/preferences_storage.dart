import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Persists non-sensitive user preferences such as appearance theme mode.
class PreferencesStorage {
  PreferencesStorage({SharedPreferences? prefs}) : _prefs = prefs;

  static const _themeModeKey = 'massit_theme_mode';
  SharedPreferences? _prefs;

  Future<SharedPreferences> _instance() async {
    return _prefs ??= await SharedPreferences.getInstance();
  }

  Future<ThemeMode> getThemeMode() async {
    final prefs = await _instance();
    final raw = prefs.getString(_themeModeKey);
    return switch (raw) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    final prefs = await _instance();
    final value = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    };
    await prefs.setString(_themeModeKey, value);
  }
}
