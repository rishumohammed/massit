import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../core/network/sse_client.dart';
import '../../domain/models/chat.dart';
import '../../domain/repositories/chat_repository.dart';

class RemoteChatRepository implements ChatRepository {
  RemoteChatRepository(this._apiClient)
      : _sseClient = SseClient(_apiClient.rawDio);

  final ApiClient _apiClient;
  final SseClient _sseClient;

  @override
  Future<ChatSession> createSession({
    String? title,
    String language = 'en',
  }) async {
    try {
      final response = await _apiClient.rawDio.post<Map<String, dynamic>>(
        '/chat/sessions',
        data: {
          if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
          'language': language,
        },
      );
      return ChatSession.fromJson(
        response.data!['session'] as Map<String, dynamic>,
      );
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<List<ChatSession>> listSessions() async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/chat/sessions',
      );
      final rawList = response.data!['sessions'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => ChatSession.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<({ChatSession session, List<ChatMessage> messages})>
      getSessionWithMessages(String sessionId) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/chat/sessions/$sessionId',
      );
      final session = ChatSession.fromJson(
        response.data!['session'] as Map<String, dynamic>,
      );
      final rawMessages =
          response.data!['messages'] as List<dynamic>? ?? const [];
      final messages = rawMessages
          .map((e) => ChatMessage.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
      return (session: session, messages: messages);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Stream<ChatStreamEvent> streamMessage({
    required String sessionId,
    required String content,
    String? language,
    String? asOfDate,
    int? topK,
    required CancelToken cancelToken,
  }) async* {
    try {
      final body = <String, dynamic>{
        'content': content,
        if (language != null) 'language': language,
        if (asOfDate != null) 'asOfDate': asOfDate,
        if (topK != null) 'topK': topK,
      };

      await for (final frame in _sseClient.streamPost(
        path: '/chat/sessions/$sessionId/messages',
        body: body,
        cancelToken: cancelToken,
      )) {
        switch (frame.event) {
          case 'meta':
            yield ChatStreamMeta(
              userMessageId: (frame.data['userMessageId'] as String?) ?? '',
              assistantMessageId:
                  (frame.data['assistantMessageId'] as String?) ?? '',
              language: (frame.data['language'] as String?) ?? 'en',
              insufficientEvidence:
                  (frame.data['insufficientEvidence'] as bool?) ?? false,
              modelUsed: frame.data['modelUsed'] as String?,
            );
          case 'token':
            yield ChatStreamToken((frame.data['delta'] as String?) ?? '');
          case 'citations':
            final rawCitations =
                frame.data['citations'] as List<dynamic>? ?? const [];
            final rawRelated =
                frame.data['relatedInstruments'] as List<dynamic>? ?? const [];
            yield ChatStreamCitations(
              citations: rawCitations
                  .map((e) =>
                      MessageCitation.fromJson(e as Map<String, dynamic>))
                  .toList(growable: false),
              relatedInstruments: rawRelated
                  .map((e) =>
                      ChatRelatedInstrument.fromJson(e as Map<String, dynamic>))
                  .toList(growable: false),
            );
          case 'done':
            final msgJson =
                frame.data['assistantMessage'] as Map<String, dynamic>?;
            final rawSources = frame.data['sources'] as List<dynamic>? ?? const [];
            if (msgJson != null) {
              final msg = ChatMessage.fromJson({
                ...msgJson,
                if (!msgJson.containsKey('sources')) 'sources': rawSources,
              });
              yield ChatStreamDone(assistantMessage: msg);
            }
          case 'error':
            yield ChatStreamError(
              (frame.data['message'] as String?) ?? 'Streaming failed',
            );
        }
      }
    } on DioException catch (err) {
      if (CancelToken.isCancel(err)) {
        return;
      }
      throw ApiClient.mapDioError(err);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<void> submitFeedback({
    required String sessionId,
    required String messageId,
    required String rating,
    String? comment,
  }) async {
    try {
      await _apiClient.rawDio.post<Map<String, dynamic>>(
        '/chat/sessions/$sessionId/feedback',
        data: {
          'messageId': messageId,
          'rating': rating,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
        },
      );
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }
}
