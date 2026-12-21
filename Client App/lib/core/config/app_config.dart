/// Runtime configuration and URL normalization for the Massit Client Reader app.
class AppConfig {
  const AppConfig._();

  static const String productionApiUrl = 'https://api.manqo.in';

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: productionApiUrl,
  );

  static const String apiPrefix = '/api/v1';

  static String get baseApiUrl => normalizeBaseApiUrl(apiBaseUrl);

  /// Strips trailing slashes and ensures `/api/v1` is appended exactly once.
  static String normalizeBaseApiUrl(String rawUrl) {
    var trimmed = rawUrl.trim();
    if (trimmed.isEmpty) {
      trimmed = apiBaseUrl;
    }
    while (trimmed.endsWith('/')) {
      trimmed = trimmed.substring(0, trimmed.length - 1);
    }
    if (trimmed.toLowerCase().endsWith(apiPrefix)) {
      return trimmed;
    }
    return '$trimmed$apiPrefix';
  }

  /// Strips `/api/v1` and trailing slashes for display and storage.
  static String normalizeServerRoot(String rawUrl) {
    var trimmed = rawUrl.trim();
    while (trimmed.endsWith('/')) {
      trimmed = trimmed.substring(0, trimmed.length - 1);
    }
    if (trimmed.toLowerCase().endsWith(apiPrefix)) {
      trimmed = trimmed.substring(0, trimmed.length - apiPrefix.length);
    }
    return trimmed.isEmpty ? apiBaseUrl : trimmed;
  }

  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 30);
}
