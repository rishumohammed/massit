import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config/app_config.dart';

/// Persists non-sensitive reader preferences, recent searches, and reading progress.
class PreferencesStorage {
  PreferencesStorage({SharedPreferences? prefs}) : _prefs = prefs;

  static const _themeModeKey = 'client_reader_theme_mode';
  static const _fontScaleKey = 'client_reader_font_scale';
  static const _recentSearchesKey = 'client_reader_recent_searches';
  static const _lastDocIdKey = 'client_reader_last_doc_id';
  static const _lastDocTitleKey = 'client_reader_last_doc_title';
  static const _lastAnchorPrefix = 'client_reader_anchor_';
  static const _serverBaseUrlKey = 'client_reader_server_base_url';

  SharedPreferences? _prefs;

  Future<SharedPreferences> _instance() async {
    return _prefs ??= await SharedPreferences.getInstance();
  }

  Future<String> getServerBaseUrl() async {
    final prefs = await _instance();
    final raw = prefs.getString(_serverBaseUrlKey);
    if (raw == null || raw.trim().isEmpty) {
      return AppConfig.normalizeServerRoot(AppConfig.apiBaseUrl);
    }
    return AppConfig.normalizeServerRoot(raw);
  }

  Future<String> setServerBaseUrl(String url) async {
    final normalized = AppConfig.normalizeServerRoot(url);
    final prefs = await _instance();
    await prefs.setString(_serverBaseUrlKey, normalized);
    return normalized;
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

  Future<double> getFontScale() async {
    final prefs = await _instance();
    final scale = prefs.getDouble(_fontScaleKey);
    if (scale == null || scale < 0.85 || scale > 1.5) return 1.0;
    return scale;
  }

  Future<void> setFontScale(double scale) async {
    final prefs = await _instance();
    await prefs.setDouble(_fontScaleKey, scale.clamp(0.85, 1.5));
  }

  Future<List<String>> getRecentSearches() async {
    final prefs = await _instance();
    return prefs.getStringList(_recentSearchesKey) ?? const <String>[];
  }

  Future<List<String>> addRecentSearch(String query) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return getRecentSearches();
    final prefs = await _instance();
    final current = List<String>.from(
      prefs.getStringList(_recentSearchesKey) ?? const <String>[],
    );
    current.removeWhere((item) => item.toLowerCase() == trimmed.toLowerCase());
    current.insert(0, trimmed);
    final capped = current.take(10).toList(growable: false);
    await prefs.setStringList(_recentSearchesKey, capped);
    return capped;
  }

  Future<void> clearRecentSearches() async {
    final prefs = await _instance();
    await prefs.remove(_recentSearchesKey);
  }

  Future<void> saveReadingProgress({
    required String documentId,
    required String documentTitle,
    String? anchorId,
  }) async {
    final prefs = await _instance();
    await prefs.setString(_lastDocIdKey, documentId);
    await prefs.setString(_lastDocTitleKey, documentTitle);
    if (anchorId != null && anchorId.isNotEmpty) {
      await prefs.setString('$_lastAnchorPrefix$documentId', anchorId);
    }
  }

  Future<({String documentId, String documentTitle, String? anchorId})?>
      getLastReadDocument() async {
    final prefs = await _instance();
    final id = prefs.getString(_lastDocIdKey);
    final title = prefs.getString(_lastDocTitleKey);
    if (id == null || id.isEmpty || title == null || title.isEmpty) {
      return null;
    }
    final anchor = prefs.getString('$_lastAnchorPrefix$id');
    return (documentId: id, documentTitle: title, anchorId: anchor);
  }

  Future<String?> getSavedAnchor(String documentId) async {
    final prefs = await _instance();
    return prefs.getString('$_lastAnchorPrefix$documentId');
  }
}

