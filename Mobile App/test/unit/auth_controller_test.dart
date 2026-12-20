import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/features/auth/auth_controller.dart';

import '../fakes.dart';

void main() {
  group('AuthController', () {
    test('login stores tokens and transitions to authenticated', () async {
      final storage = InMemoryTokenStorage();
      final repo = FakeAuthRepository();
      final controller = AuthController(
        authRepository: repo,
        tokenStorage: storage,
      );

      final ok = await controller.login(
        email: 'user@massit.test',
        password: 'password123',
      );

      expect(ok, isTrue);
      expect(controller.state.status, AuthStatus.authenticated);
      expect(controller.state.user?.email, 'user@massit.test');
      expect(storage.accessToken, 'access-123');
      expect(storage.refreshToken, 'refresh-123');
    });

    test('restoreSession rotates tokens when access token returns 401', () async {
      final storage = InMemoryTokenStorage()
        ..accessToken = 'expired-access'
        ..refreshToken = 'valid-refresh';
      final repo = FakeAuthRepository()..failGetCurrentUserWith401 = true;
      final controller = AuthController(
        authRepository: repo,
        tokenStorage: storage,
      );

      await controller.restoreSession();

      expect(controller.state.status, AuthStatus.authenticated);
      expect(storage.accessToken, 'access-rotated');
      expect(storage.refreshToken, 'refresh-rotated');
    });

    test('logout clears tokens and notifies repository', () async {
      final storage = InMemoryTokenStorage()
        ..accessToken = 'a'
        ..refreshToken = 'r';
      final repo = FakeAuthRepository();
      final controller = AuthController(
        authRepository: repo,
        tokenStorage: storage,
      );

      await controller.logout();

      expect(repo.logoutCalled, isTrue);
      expect(storage.accessToken, isNull);
      expect(storage.refreshToken, isNull);
      expect(controller.state.status, AuthStatus.unauthenticated);
    });
  });
}
