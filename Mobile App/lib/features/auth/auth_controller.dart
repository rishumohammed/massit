import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/network/api_exceptions.dart';
import '../../core/storage/preferences_storage.dart';
import '../../core/storage/token_storage.dart';
import '../../data/repositories/remote_auth_repository.dart';
import '../../data/repositories/remote_chat_repository.dart';
import '../../data/repositories/remote_document_repository.dart';
import '../../domain/models/user.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../domain/repositories/chat_repository.dart';
import '../../domain/repositories/document_repository.dart';

// ---------------------------------------------------------------------------
// Core & Repository Providers (overridable in tests)
// ---------------------------------------------------------------------------

final tokenStorageProvider = Provider<TokenStorage>((ref) {
  return SecureTokenStorage();
});

final preferencesStorageProvider = Provider<PreferencesStorage>((ref) {
  return PreferencesStorage();
});

final Provider<ApiClient> apiClientProvider = Provider<ApiClient>((ref) {
  final tokenStorage = ref.watch(tokenStorageProvider);
  final client = ApiClient(tokenStorage: tokenStorage);
  client.setOnSessionExpired(() {
    ref.read(authControllerProvider.notifier).forceLogout();
  });
  return client;
});

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return RemoteAuthRepository(ref.watch(apiClientProvider));
});

final documentRepositoryProvider = Provider<DocumentRepository>((ref) {
  return RemoteDocumentRepository(ref.watch(apiClientProvider));
});

final chatRepositoryProvider = Provider<ChatRepository>((ref) {
  return RemoteChatRepository(ref.watch(apiClientProvider));
});

// ---------------------------------------------------------------------------
// Auth State & Controller
// ---------------------------------------------------------------------------

enum AuthStatus { unknown, authenticated, unauthenticated }

class AuthState {
  const AuthState({
    required this.status,
    this.user,
    this.isLoading = false,
    this.errorMessage,
  });

  const AuthState.unknown()
      : status = AuthStatus.unknown,
        user = null,
        isLoading = false,
        errorMessage = null;

  const AuthState.authenticated(User this.user)
      : status = AuthStatus.authenticated,
        isLoading = false,
        errorMessage = null;

  const AuthState.unauthenticated({this.errorMessage, this.isLoading = false})
      : status = AuthStatus.unauthenticated,
        user = null;

  final AuthStatus status;
  final User? user;
  final bool isLoading;
  final String? errorMessage;

  AuthState copyWith({
    AuthStatus? status,
    User? user,
    bool? isLoading,
    String? errorMessage,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: user ?? this.user,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage,
    );
  }
}

class AuthController extends StateNotifier<AuthState> {
  AuthController({
    required AuthRepository authRepository,
    required TokenStorage tokenStorage,
  })  : _authRepository = authRepository,
        _tokenStorage = tokenStorage,
        super(const AuthState.unknown());

  final AuthRepository _authRepository;
  final TokenStorage _tokenStorage;

  Future<void> restoreSession() async {
    try {
      final access = await _tokenStorage.getAccessToken();
      final refresh = await _tokenStorage.getRefreshToken();
      if ((access == null || access.isEmpty) &&
          (refresh == null || refresh.isEmpty)) {
        state = const AuthState.unauthenticated();
        return;
      }

      if (access != null && access.isNotEmpty) {
        try {
          final user = await _authRepository.getCurrentUser();
          state = AuthState.authenticated(user);
          return;
        } on ApiException catch (e) {
          if (!e.isUnauthorized) {
            state = AuthState.unauthenticated(errorMessage: e.message);
            return;
          }
        }
      }

      if (refresh != null && refresh.isNotEmpty) {
        final refreshed = await _authRepository.refresh(refresh);
        await _tokenStorage.saveTokens(
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
        );
        state = AuthState.authenticated(refreshed.user);
        return;
      }

      await _tokenStorage.clearTokens();
      state = const AuthState.unauthenticated();
    } on ApiException catch (e) {
      await _tokenStorage.clearTokens();
      state = AuthState.unauthenticated(errorMessage: e.message);
    } catch (_) {
      await _tokenStorage.clearTokens();
      state = const AuthState.unauthenticated();
    }
  }

  Future<bool> login({
    required String email,
    required String password,
  }) async {
    state = state.copyWith(isLoading: true, errorMessage: null);
    try {
      final result = await _authRepository.login(
        email: email,
        password: password,
      );
      await _tokenStorage.saveTokens(
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      );
      state = AuthState.authenticated(result.user);
      return true;
    } on ApiException catch (e) {
      state = AuthState.unauthenticated(
        isLoading: false,
        errorMessage: e.message,
      );
      return false;
    } catch (e) {
      state = AuthState.unauthenticated(
        isLoading: false,
        errorMessage: 'Sign in failed: $e',
      );
      return false;
    }
  }

  Future<void> logout() async {
    state = state.copyWith(isLoading: true);
    try {
      final refresh = await _tokenStorage.getRefreshToken();
      await _authRepository.logout(refreshToken: refresh);
    } catch (_) {
      // Clear local session even if network logout fails
    } finally {
      await _tokenStorage.clearTokens();
      state = const AuthState.unauthenticated();
    }
  }

  void forceLogout() {
    state = const AuthState.unauthenticated(
      errorMessage: 'Your session expired. Please sign in again.',
    );
  }
}

final StateNotifierProvider<AuthController, AuthState> authControllerProvider =
    StateNotifierProvider<AuthController, AuthState>((ref) {
  return AuthController(
    authRepository: ref.watch(authRepositoryProvider),
    tokenStorage: ref.watch(tokenStorageProvider),
  );
});
