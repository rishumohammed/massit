import 'dart:async';

import 'package:dio/dio.dart';

import '../config/app_config.dart';
import '../storage/token_storage.dart';
import 'api_exceptions.dart';

/// Callback invoked when refresh token rotation fails and the user must re-login.
typedef SessionExpiredCallback = void Function();

/// Dio-based HTTP client with automatic JWT Bearer injection and
/// single-flight refresh token rotation on HTTP 401.
class ApiClient {
  ApiClient({
    required TokenStorage tokenStorage,
    Future<String> Function()? getServerUrl,
    Dio? dio,
    SessionExpiredCallback? onSessionExpired,
  })  : _tokenStorage = tokenStorage,
        _getServerUrl = getServerUrl,
        _onSessionExpired = onSessionExpired,
        _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: AppConfig.baseApiUrl,
                connectTimeout: AppConfig.connectTimeout,
                receiveTimeout: AppConfig.receiveTimeout,
                headers: const {
                  'Content-Type': 'application/json',
                  'Accept': 'application/json',
                },
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: _handleRequest,
        onError: _handleError,
      ),
    );
  }

  final TokenStorage _tokenStorage;
  final Future<String> Function()? _getServerUrl;
  final Dio _dio;
  SessionExpiredCallback? _onSessionExpired;
  Completer<bool>? _refreshCompleter;

  Dio get rawDio => _dio;

  void setBaseUrl(String rawUrl) {
    _dio.options.baseUrl = AppConfig.normalizeBaseApiUrl(rawUrl);
  }

  void setOnSessionExpired(SessionExpiredCallback callback) {
    _onSessionExpired = callback;
  }

  Future<void> _handleRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (_getServerUrl != null) {
      final resolved = AppConfig.normalizeBaseApiUrl(await _getServerUrl());
      _dio.options.baseUrl = resolved;
      options.baseUrl = resolved;
    }
    final skipAuth = options.extra['skipAuth'] == true;
    if (!skipAuth) {
      final token = await _tokenStorage.getAccessToken();
      if (token != null && token.isNotEmpty) {
        options.headers['Authorization'] = 'Bearer $token';
      }
    }
    handler.next(options);
  }

  Future<void> _handleError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final statusCode = err.response?.statusCode;
    final requestOptions = err.requestOptions;
    final isAuthEndpoint = requestOptions.path.contains('/auth/login') ||
        requestOptions.path.contains('/auth/refresh');
    final alreadyRetried = requestOptions.extra['retried'] == true;

    if (statusCode == 401 && !isAuthEndpoint && !alreadyRetried) {
      final refreshed = await _refreshTokensSingleFlight();
      if (refreshed) {
        final newToken = await _tokenStorage.getAccessToken();
        final retryOptions = requestOptions.copyWith(
          extra: {...requestOptions.extra, 'retried': true},
          headers: {
            ...requestOptions.headers,
            if (newToken != null) 'Authorization': 'Bearer $newToken',
          },
        );
        try {
          final response = await _dio.fetch<dynamic>(retryOptions);
          return handler.resolve(response);
        } on DioException catch (retryErr) {
          return handler.next(retryErr);
        }
      } else {
        await _tokenStorage.clearTokens();
        _onSessionExpired?.call();
      }
    }

    handler.next(err);
  }

  Future<bool> _refreshTokensSingleFlight() async {
    if (_refreshCompleter != null) {
      return _refreshCompleter!.future;
    }
    _refreshCompleter = Completer<bool>();
    try {
      final refreshToken = await _tokenStorage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        _refreshCompleter!.complete(false);
        return false;
      }
      final response = await _dio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
        options: Options(extra: const {'skipAuth': true}),
      );
      final data = response.data;
      if (data != null &&
          data['accessToken'] is String &&
          data['refreshToken'] is String) {
        await _tokenStorage.saveTokens(
          accessToken: data['accessToken'] as String,
          refreshToken: data['refreshToken'] as String,
        );
        _refreshCompleter!.complete(true);
        return true;
      }
      _refreshCompleter!.complete(false);
      return false;
    } catch (_) {
      _refreshCompleter!.complete(false);
      return false;
    } finally {
      _refreshCompleter = null;
    }
  }

  /// Maps Dio errors into structured [ApiException] matching backend `errorHandler`.
  static ApiException mapDioError(Object error) {
    if (error is ApiException) return error;
    if (error is DioException) {
      final status = error.response?.statusCode;
      final data = error.response?.data;
      if (data is Map<String, dynamic>) {
        final errObj = data['error'];
        if (errObj is Map<String, dynamic>) {
          return ApiException(
            statusCode: status,
            code: errObj['code'] as String?,
            message: (errObj['message'] as String?) ?? 'Request failed',
            details: errObj['details'],
          );
        }
      }
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.connectionError) {
        return const ApiException(
          message: 'Network unavailable. Check your connection and try again.',
          code: 'NETWORK_ERROR',
        );
      }
      return ApiException(
        statusCode: status,
        message: error.message ?? 'Unexpected network error',
      );
    }
    return ApiException(message: error.toString());
  }
}

