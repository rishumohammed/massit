import 'package:dio/dio.dart';

import '../models/chat.dart';

abstract class ChatRepository {
  Future<ChatSession> createSession({
    String? title,
    String language = 'en',
  });

  Future<List<ChatSession>> listSessions();

  Future<({ChatSession session, List<ChatMessage> messages})>
      getSessionWithMessages(String sessionId);

  Stream<ChatStreamEvent> streamMessage({
    required String sessionId,
    required String content,
    String? language,
    String? asOfDate,
    int? topK,
    required CancelToken cancelToken,
  });

  Future<void> submitFeedback({
    required String sessionId,
    required String messageId,
    required String rating, // 'helpful' | 'unhelpful'
    String? comment,
  });
}
