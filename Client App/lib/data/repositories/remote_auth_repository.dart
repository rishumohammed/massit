import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../domain/models/user.dart';
import '../../domain/repositories/auth_repository.dart';

class RemoteAuthRepository implements AuthRepository {
  RemoteAuthRepository(this._apiClient);

  final ApiClient _apiClient;

  @override
  Future<AuthTokenResponse> login({
    required String email,
    required String password,
  }) async {
    try {
      final response = await _apiClient.rawDio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {'email': email.trim(), 'password': password},
        options: Options(extra: const {'skipAuth': true}),
      );
      return AuthTokenResponse.fromJson(response.data!);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<AuthTokenResponse> refresh(String refreshToken) async {
    try {
      final response = await _apiClient.rawDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
        options: Options(extra: const {'skipAuth': true}),
      );
      return AuthTokenResponse.fromJson(response.data!);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<void> logout({String? refreshToken}) async {
    try {
      await _apiClient.rawDio.post<void>(
        '/auth/logout',
        data: {
          if (refreshToken != null && refreshToken.isNotEmpty)
            'refreshToken': refreshToken,
        },
      );
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<User> getCurrentUser() async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/auth/me',
      );
      return User.fromJson(response.data!['user'] as Map<String, dynamic>);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }
}

