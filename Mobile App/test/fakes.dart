import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:massit_document_assistant/core/network/api_exceptions.dart';
import 'package:massit_document_assistant/core/storage/preferences_storage.dart';
import 'package:massit_document_assistant/core/storage/token_storage.dart';
import 'package:massit_document_assistant/domain/models/chat.dart';
import 'package:massit_document_assistant/domain/models/document.dart';
import 'package:massit_document_assistant/domain/models/user.dart';
import 'package:massit_document_assistant/domain/repositories/auth_repository.dart';
import 'package:massit_document_assistant/domain/repositories/chat_repository.dart';
import 'package:massit_document_assistant/domain/repositories/document_repository.dart';
import 'package:flutter/material.dart';

class InMemoryTokenStorage implements TokenStorage {
  String? accessToken;
  String? refreshToken;

  @override
  Future<void> clearTokens() async {
    accessToken = null;
    refreshToken = null;
  }

  @override
  Future<String?> getAccessToken() async => accessToken;

  @override
  Future<String?> getRefreshToken() async => refreshToken;

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }
}

class InMemoryPreferencesStorage extends PreferencesStorage {
  ThemeMode _mode = ThemeMode.system;

  @override
  Future<ThemeMode> getThemeMode() async => _mode;

  @override
  Future<void> setThemeMode(ThemeMode mode) async {
    _mode = mode;
  }
}

class FakeAuthRepository implements AuthRepository {
  User sampleUser = const User(
    id: 'user-1',
    email: 'user@massit.test',
    fullName: 'Asha Menon',
    roles: ['individual_user'],
    status: 'active',
  );

  bool failLogin = false;
  bool failGetCurrentUserWith401 = false;
  bool logoutCalled = false;

  @override
  Future<User> getCurrentUser() async {
    if (failGetCurrentUserWith401) {
      throw const ApiException(
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Token expired',
      );
    }
    return sampleUser;
  }

  @override
  Future<AuthTokenResponse> login({
    required String email,
    required String password,
  }) async {
    if (failLogin) {
      throw const ApiException(
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      );
    }
    return AuthTokenResponse(
      accessToken: 'access-123',
      refreshToken: 'refresh-123',
      expiresIn: 900,
      user: sampleUser,
    );
  }

  @override
  Future<void> logout({String? refreshToken}) async {
    logoutCalled = true;
  }

  @override
  Future<AuthTokenResponse> refresh(String refreshToken) async {
    return AuthTokenResponse(
      accessToken: 'access-rotated',
      refreshToken: 'refresh-rotated',
      expiresIn: 900,
      user: sampleUser,
    );
  }
}

class FakeDocumentRepository implements DocumentRepository {
  List<DocumentModel> documents = const [
    DocumentModel(
      id: 'doc-1',
      categoryId: 'cat-1',
      title: 'Kerala Municipality Building Rules 2019',
      referenceNumber: 'G.O.(P) No. 77/2019/LSGD',
      issuingAuthority: 'Local Self Government Department',
      language: 'en',
      status: 'published',
      isPlatformWide: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    ),
    DocumentModel(
      id: 'doc-2',
      categoryId: 'cat-2',
      title: 'കെട്ടിട നിർമ്മാണ ഭേദഗതി ഉത്തരവ് 2024',
      referenceNumber: 'GO-ML-2024-12',
      issuingAuthority: 'LSGD Kerala',
      language: 'ml',
      status: 'published',
      isPlatformWide: false,
      createdAt: '2026-01-02T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    ),
  ];

  List<DocumentCategory> categories = const [
    DocumentCategory(
      id: 'cat-1',
      name: 'Building Rules',
      slug: 'building-rules',
      createdAt: '2026-01-01T00:00:00Z',
    ),
    DocumentCategory(
      id: 'cat-2',
      name: 'Amendments',
      slug: 'amendments',
      createdAt: '2026-01-01T00:00:00Z',
    ),
  ];

  bool denyPdfAccess = false;

  @override
  Future<Uint8List> downloadDocumentFile(String documentId) async {
    if (denyPdfAccess) {
      throw const ApiException(
        statusCode: 403,
        code: 'DOCUMENT_ACCESS_DENIED',
        message: 'Access to this document is denied',
      );
    }
    return Uint8List.fromList([0x25, 0x50, 0x44, 0x46]);
  }

  @override
  Future<DocumentDetailsBundle> getDocumentDetails(String documentId) async {
    final doc = documents.firstWhere((d) => d.id == documentId);
    return DocumentDetailsBundle(
      document: doc,
      versions: const [
        DocumentVersion(
          id: 'ver-1',
          documentId: 'doc-1',
          versionNumber: '1.0',
          effectiveFrom: '2019-11-08',
          status: 'published',
        ),
      ],
      instruments: const [],
    );
  }

  @override
  Future<List<DocumentVersion>> getDocumentVersions(String documentId) async {
    return const [];
  }

  @override
  Future<List<RelatedInstrumentItem>> getRelatedInstruments(
    String documentId, {
    String? asOfDate,
  }) async {
    return const [];
  }

  @override
  Future<List<DocumentModel>> listAuthorizedDocuments() async => documents;

  @override
  Future<List<DocumentCategory>> listCategories() async => categories;
}

class FakeChatRepository implements ChatRepository {
  List<ChatSession> sessions = const [
    ChatSession(
      id: 'sess-1',
      userId: 'user-1',
      title: 'Setback enquiry',
      language: 'en',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    ),
  ];

  List<ChatMessage> sessionMessages = const [];
  List<ChatStreamEvent> streamToEmit = const [];
  String? lastFeedbackRating;

  @override
  Future<ChatSession> createSession({
    String? title,
    String language = 'en',
  }) async {
    return ChatSession(
      id: 'sess-new',
      userId: 'user-1',
      title: title ?? 'New Conversation',
      language: language,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    );
  }

  @override
  Future<({ChatSession session, List<ChatMessage> messages})>
      getSessionWithMessages(String sessionId) async {
    return (
      session: sessions.first,
      messages: sessionMessages,
    );
  }

  @override
  Future<List<ChatSession>> listSessions() async => sessions;

  @override
  Stream<ChatStreamEvent> streamMessage({
    required String sessionId,
    required String content,
    String? language,
    String? asOfDate,
    int? topK,
    required CancelToken cancelToken,
  }) async* {
    for (final ev in streamToEmit) {
      if (cancelToken.isCancelled) return;
      yield ev;
    }
  }

  @override
  Future<void> submitFeedback({
    required String sessionId,
    required String messageId,
    required String rating,
    String? comment,
  }) async {
    lastFeedbackRating = rating;
  }
}
