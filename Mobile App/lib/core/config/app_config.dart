/// Runtime configuration for the mobile application.
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:4000',
  );

  static const String apiPrefix = '/api/v1';

  static String get baseApiUrl => '$apiBaseUrl$apiPrefix';

  static const Duration connectTimeout = Duration(seconds: 15);
  static const Duration receiveTimeout = Duration(seconds: 30);
  static const Duration streamTimeout = Duration(seconds: 90);
}
