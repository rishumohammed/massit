import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/storage/preferences_storage.dart';
import '../auth/auth_controller.dart';

class ThemeController extends StateNotifier<ThemeMode> {
  ThemeController(this._storage) : super(ThemeMode.system);

  final PreferencesStorage _storage;

  Future<void> load() async {
    state = await _storage.getThemeMode();
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    state = mode;
    await _storage.setThemeMode(mode);
  }
}

final themeControllerProvider =
    StateNotifierProvider<ThemeController, ThemeMode>((ref) {
  final controller = ThemeController(ref.watch(preferencesStorageProvider));
  controller.load();
  return controller;
});
