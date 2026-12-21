import '../models/user.dart';

abstract class AuthRepository {
  Future<AuthTokenResponse> login({
    required String email,
    required String password,
  });

  Future<AuthTokenResponse> refresh(String refreshToken);

  Future<void> logout({String? refreshToken});

  Future<User> getCurrentUser();
}

