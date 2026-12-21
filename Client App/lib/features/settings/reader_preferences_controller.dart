import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/config/app_config.dart';
import '../../core/storage/preferences_storage.dart';
import '../auth/auth_controller.dart';

class ReaderPreferencesState {
  const ReaderPreferencesState({
    this.themeMode = ThemeMode.system,
    this.fontScale = 1.0,
    this.recentSearches = const <String>[],
    this.lastReadDocId,
    this.lastReadDocTitle,
    this.lastReadAnchorId,
    this.serverBaseUrl = AppConfig.productionApiUrl,
  });

  final ThemeMode themeMode;
  final double fontScale;
  final List<String> recentSearches;
  final String? lastReadDocId;
  final String? lastReadDocTitle;
  final String? lastReadAnchorId;
  final String serverBaseUrl;

  ReaderPreferencesState copyWith({
    ThemeMode? themeMode,
    double? fontScale,
    List<String>? recentSearches,
    String? lastReadDocId,
    String? lastReadDocTitle,
    String? lastReadAnchorId,
    String? serverBaseUrl,
  }) {
    return ReaderPreferencesState(
      themeMode: themeMode ?? this.themeMode,
      fontScale: fontScale ?? this.fontScale,
      recentSearches: recentSearches ?? this.recentSearches,
      lastReadDocId: lastReadDocId ?? this.lastReadDocId,
      lastReadDocTitle: lastReadDocTitle ?? this.lastReadDocTitle,
      lastReadAnchorId: lastReadAnchorId ?? this.lastReadAnchorId,
      serverBaseUrl: serverBaseUrl ?? this.serverBaseUrl,
    );
  }
}

class ReaderPreferencesController
    extends StateNotifier<ReaderPreferencesState> {
  ReaderPreferencesController(this._storage)
      : super(
          ReaderPreferencesState(
            serverBaseUrl: AppConfig.normalizeServerRoot(AppConfig.apiBaseUrl),
          ),
        ) {
    load();
  }

  final PreferencesStorage _storage;

  Future<void> load() async {
    final theme = await _storage.getThemeMode();
    final scale = await _storage.getFontScale();
    final recent = await _storage.getRecentSearches();
    final lastRead = await _storage.getLastReadDocument();
    final serverUrl = await _storage.getServerBaseUrl();
    state = ReaderPreferencesState(
      themeMode: theme,
      fontScale: scale,
      recentSearches: recent,
      lastReadDocId: lastRead?.documentId,
      lastReadDocTitle: lastRead?.documentTitle,
      lastReadAnchorId: lastRead?.anchorId,
      serverBaseUrl: serverUrl,
    );
  }

  Future<String> setServerBaseUrl(String url) async {
    final normalized = await _storage.setServerBaseUrl(url);
    state = state.copyWith(serverBaseUrl: normalized);
    return normalized;
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    state = state.copyWith(themeMode: mode);
    await _storage.setThemeMode(mode);
  }

  Future<void> setFontScale(double scale) async {
    final clamped = scale.clamp(0.85, 1.5);
    state = state.copyWith(fontScale: clamped);
    await _storage.setFontScale(clamped);
  }

  Future<void> addRecentSearch(String query) async {
    final updated = await _storage.addRecentSearch(query);
    state = state.copyWith(recentSearches: updated);
  }

  Future<void> clearRecentSearches() async {
    await _storage.clearRecentSearches();
    state = state.copyWith(recentSearches: const <String>[]);
  }

  Future<void> recordReadingProgress({
    required String documentId,
    required String documentTitle,
    String? anchorId,
  }) async {
    state = state.copyWith(
      lastReadDocId: documentId,
      lastReadDocTitle: documentTitle,
      lastReadAnchorId: anchorId ?? state.lastReadAnchorId,
    );
    await _storage.saveReadingProgress(
      documentId: documentId,
      documentTitle: documentTitle,
      anchorId: anchorId,
    );
  }
}

final readerPreferencesProvider = StateNotifierProvider<
    ReaderPreferencesController, ReaderPreferencesState>((ref) {
  return ReaderPreferencesController(ref.watch(preferencesStorageProvider));
});

