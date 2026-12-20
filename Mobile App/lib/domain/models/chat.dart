/// Chat session aligned with `ChatSession` in Backend.
class ChatSession {
  const ChatSession({
    required this.id,
    required this.userId,
    this.title,
    required this.language,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String userId;
  final String? title;
  final String language;
  final String createdAt;
  final String updatedAt;

  String get displayTitle =>
      (title != null && title!.trim().isNotEmpty) ? title! : 'New Conversation';

  factory ChatSession.fromJson(Map<String, dynamic> json) {
    return ChatSession(
      id: json['id'] as String,
      userId: (json['userId'] as String?) ?? '',
      title: json['title'] as String?,
      language: (json['language'] as String?) ?? 'en',
      createdAt: (json['createdAt'] as String?) ?? '',
      updatedAt: (json['updatedAt'] as String?) ?? '',
    );
  }
}

/// Citation card model supporting both SSE `citations` event (`CitationSource`)
/// and persisted `MessageSource` in `GET /api/v1/chat/sessions/:id`.
class MessageCitation {
  const MessageCitation({
    required this.documentId,
    this.documentTitle,
    this.instrumentId,
    this.instrumentTitle,
    this.instrumentType,
    this.versionId,
    this.versionNumber,
    this.sectionRef,
    this.chapterRef,
    this.pageNumber,
    this.pageEnd,
    required this.snippet,
    this.score,
    this.accessRevoked = false,
  });

  final String documentId;
  final String? documentTitle;
  final String? instrumentId;
  final String? instrumentTitle;
  final String? instrumentType;
  final String? versionId;
  final String? versionNumber;
  final String? sectionRef;
  final String? chapterRef;
  final int? pageNumber;
  final int? pageEnd;
  final String snippet;
  final double? score;
  final bool accessRevoked;

  String get titleLabel =>
      documentTitle ?? instrumentTitle ?? 'Document Reference';

  factory MessageCitation.fromJson(Map<String, dynamic> json) {
    return MessageCitation(
      documentId: json['documentId'] as String,
      documentTitle: json['documentTitle'] as String?,
      instrumentId: json['instrumentId'] as String?,
      instrumentTitle: json['instrumentTitle'] as String?,
      instrumentType: json['instrumentType'] as String?,
      versionId:
          (json['versionId'] as String?) ?? (json['documentVersionId'] as String?),
      versionNumber: json['versionNumber'] as String?,
      sectionRef: json['sectionRef'] as String?,
      chapterRef: json['chapterRef'] as String?,
      pageNumber: (json['pageNumber'] as num?)?.toInt(),
      pageEnd: (json['pageEnd'] as num?)?.toInt(),
      snippet: (json['snippet'] as String?) ?? '',
      score: ((json['score'] ?? json['relevanceScore']) as num?)?.toDouble(),
      accessRevoked: (json['accessRevoked'] as bool?) ?? false,
    );
  }
}

/// Related regulatory instrument returned in SSE `citations` event.
class ChatRelatedInstrument {
  const ChatRelatedInstrument({
    required this.instrumentId,
    required this.title,
    required this.instrumentType,
    required this.relationshipType,
    this.effectiveFrom,
    this.effectiveTo,
  });

  final String instrumentId;
  final String title;
  final String instrumentType;
  final String relationshipType;
  final String? effectiveFrom;
  final String? effectiveTo;

  factory ChatRelatedInstrument.fromJson(Map<String, dynamic> json) {
    return ChatRelatedInstrument(
      instrumentId: json['instrumentId'] as String,
      title: json['title'] as String,
      instrumentType: (json['instrumentType'] as String?) ?? 'amendment',
      relationshipType: (json['relationshipType'] as String?) ?? 'amends',
      effectiveFrom: json['effectiveFrom'] as String?,
      effectiveTo: json['effectiveTo'] as String?,
    );
  }
}

/// Chat message in a session, including streaming state and feedback.
class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.sessionId,
    required this.role,
    required this.content,
    required this.language,
    this.insufficientEvidence = false,
    this.modelUsed,
    this.tokensUsed,
    required this.createdAt,
    this.citations = const [],
    this.relatedInstruments = const [],
    this.isStreaming = false,
    this.feedbackRating,
  });

  final String id;
  final String sessionId;
  final String role; // 'user' | 'assistant' | 'system'
  final String content;
  final String language;
  final bool insufficientEvidence;
  final String? modelUsed;
  final int? tokensUsed;
  final String createdAt;
  final List<MessageCitation> citations;
  final List<ChatRelatedInstrument> relatedInstruments;
  final bool isStreaming;
  final String? feedbackRating; // 'helpful' | 'unhelpful'

  bool get isUser => role == 'user';
  bool get isAssistant => role == 'assistant';

  ChatMessage copyWith({
    String? id,
    String? content,
    String? language,
    bool? insufficientEvidence,
    String? modelUsed,
    int? tokensUsed,
    List<MessageCitation>? citations,
    List<ChatRelatedInstrument>? relatedInstruments,
    bool? isStreaming,
    String? feedbackRating,
  }) {
    return ChatMessage(
      id: id ?? this.id,
      sessionId: sessionId,
      role: role,
      content: content ?? this.content,
      language: language ?? this.language,
      insufficientEvidence: insufficientEvidence ?? this.insufficientEvidence,
      modelUsed: modelUsed ?? this.modelUsed,
      tokensUsed: tokensUsed ?? this.tokensUsed,
      createdAt: createdAt,
      citations: citations ?? this.citations,
      relatedInstruments: relatedInstruments ?? this.relatedInstruments,
      isStreaming: isStreaming ?? this.isStreaming,
      feedbackRating: feedbackRating ?? this.feedbackRating,
    );
  }

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    final rawSources = json['sources'] as List<dynamic>? ?? const [];
    return ChatMessage(
      id: json['id'] as String,
      sessionId: (json['sessionId'] as String?) ?? '',
      role: json['role'] as String,
      content: (json['content'] as String?) ?? '',
      language: (json['language'] as String?) ?? 'en',
      insufficientEvidence: (json['insufficientEvidence'] as bool?) ?? false,
      modelUsed: json['modelUsed'] as String?,
      tokensUsed: (json['tokensUsed'] as num?)?.toInt(),
      createdAt: (json['createdAt'] as String?) ?? '',
      citations: rawSources
          .map((e) => MessageCitation.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
    );
  }
}

/// Union event emitted while streaming an assistant reply.
sealed class ChatStreamEvent {
  const ChatStreamEvent();
}

class ChatStreamMeta extends ChatStreamEvent {
  const ChatStreamMeta({
    required this.userMessageId,
    required this.assistantMessageId,
    required this.language,
    required this.insufficientEvidence,
    this.modelUsed,
  });

  final String userMessageId;
  final String assistantMessageId;
  final String language;
  final bool insufficientEvidence;
  final String? modelUsed;
}

class ChatStreamToken extends ChatStreamEvent {
  const ChatStreamToken(this.delta);
  final String delta;
}

class ChatStreamCitations extends ChatStreamEvent {
  const ChatStreamCitations({
    required this.citations,
    required this.relatedInstruments,
  });

  final List<MessageCitation> citations;
  final List<ChatRelatedInstrument> relatedInstruments;
}

class ChatStreamDone extends ChatStreamEvent {
  const ChatStreamDone({required this.assistantMessage});
  final ChatMessage assistantMessage;
}

class ChatStreamError extends ChatStreamEvent {
  const ChatStreamError(this.message);
  final String message;
}
