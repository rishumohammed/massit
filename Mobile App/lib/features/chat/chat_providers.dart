import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../domain/models/chat.dart';
import '../../domain/repositories/chat_repository.dart';
import '../auth/auth_controller.dart';

// ---------------------------------------------------------------------------
// Chat Sessions List Controller
// ---------------------------------------------------------------------------

class ChatSessionsController
    extends AutoDisposeAsyncNotifier<List<ChatSession>> {
  @override
  Future<List<ChatSession>> build() async {
    return ref.watch(chatRepositoryProvider).listSessions();
  }

  Future<ChatSession> createSession({
    String? title,
    String language = 'en',
  }) async {
    final session = await ref
        .read(chatRepositoryProvider)
        .createSession(title: title, language: language);
    final current = state.valueOrNull ?? const <ChatSession>[];
    state = AsyncData([session, ...current]);
    return session;
  }

  Future<void> refresh() async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(
      () => ref.read(chatRepositoryProvider).listSessions(),
    );
  }
}

final chatSessionsProvider =
    AutoDisposeAsyncNotifierProvider<ChatSessionsController, List<ChatSession>>(
  ChatSessionsController.new,
);

// ---------------------------------------------------------------------------
// Single Chat Session + SSE Streaming Controller
// ---------------------------------------------------------------------------

class ChatRoomState {
  const ChatRoomState({
    this.session,
    this.messages = const [],
    this.isLoading = false,
    this.isStreaming = false,
    this.errorMessage,
    this.language = 'en',
    this.asOfDate,
    this.suggestedFollowUps = const [],
  });

  final ChatSession? session;
  final List<ChatMessage> messages;
  final bool isLoading;
  final bool isStreaming;
  final String? errorMessage;
  final String language;
  final String? asOfDate;
  final List<String> suggestedFollowUps;

  ChatRoomState copyWith({
    ChatSession? session,
    List<ChatMessage>? messages,
    bool? isLoading,
    bool? isStreaming,
    String? errorMessage,
    bool clearError = false,
    String? language,
    String? asOfDate,
    bool clearAsOfDate = false,
    List<String>? suggestedFollowUps,
  }) {
    return ChatRoomState(
      session: session ?? this.session,
      messages: messages ?? this.messages,
      isLoading: isLoading ?? this.isLoading,
      isStreaming: isStreaming ?? this.isStreaming,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      language: language ?? this.language,
      asOfDate: clearAsOfDate ? null : (asOfDate ?? this.asOfDate),
      suggestedFollowUps: suggestedFollowUps ?? this.suggestedFollowUps,
    );
  }
}

class ChatRoomController extends StateNotifier<ChatRoomState> {
  ChatRoomController({
    required ChatRepository repository,
    required this.sessionId,
    String initialLanguage = 'en',
  })  : _repository = repository,
        super(ChatRoomState(language: initialLanguage));

  final ChatRepository _repository;
  final String sessionId;
  CancelToken? _activeCancelToken;
  StreamSubscription<ChatStreamEvent>? _streamSub;
  String? _lastUserPrompt;

  Future<void> loadSession() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final result = await _repository.getSessionWithMessages(sessionId);
      state = state.copyWith(
        session: result.session,
        messages: result.messages,
        language: result.session.language,
        isLoading: false,
        suggestedFollowUps: _buildSuggestedFollowUps(result.session.language),
      );
    } on ApiException catch (e) {
      state = state.copyWith(isLoading: false, errorMessage: e.message);
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load conversation: $e',
      );
    }
  }

  void setLanguage(String language) {
    state = state.copyWith(
      language: language,
      suggestedFollowUps: _buildSuggestedFollowUps(language),
    );
  }

  void setAsOfDate(String? date) {
    state = state.copyWith(asOfDate: date, clearAsOfDate: date == null);
  }

  Future<void> sendMessage(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty || state.isStreaming) return;
    _lastUserPrompt = trimmed;

    final nowIso = DateTime.now().toIso8601String();
    final tempUserId = 'temp-user-${DateTime.now().microsecondsSinceEpoch}';
    final tempAssistantId =
        'temp-assistant-${DateTime.now().microsecondsSinceEpoch}';

    final userMsg = ChatMessage(
      id: tempUserId,
      sessionId: sessionId,
      role: 'user',
      content: trimmed,
      language: state.language,
      createdAt: nowIso,
    );
    final placeholderAssistant = ChatMessage(
      id: tempAssistantId,
      sessionId: sessionId,
      role: 'assistant',
      content: '',
      language: state.language,
      createdAt: nowIso,
      isStreaming: true,
    );

    state = state.copyWith(
      messages: [...state.messages, userMsg, placeholderAssistant],
      isStreaming: true,
      clearError: true,
    );

    _activeCancelToken = CancelToken();
    final contentBuffer = StringBuffer();
    var currentAssistantId = tempAssistantId;
    var currentCitations = <MessageCitation>[];
    var currentRelated = <ChatRelatedInstrument>[];
    var insufficientEvidence = false;
    String? modelUsed;
    var resolvedLanguage = state.language;

    final completer = Completer<void>();

    _streamSub = _repository
        .streamMessage(
      sessionId: sessionId,
      content: trimmed,
      language: state.language,
      asOfDate: state.asOfDate,
      cancelToken: _activeCancelToken!,
    )
        .listen(
      (event) {
        switch (event) {
          case ChatStreamMeta():
            currentAssistantId = event.assistantMessageId;
            insufficientEvidence = event.insufficientEvidence;
            modelUsed = event.modelUsed;
            resolvedLanguage = event.language;
            _updateAssistantMessage(
              matchId: tempAssistantId,
              fallbackId: currentAssistantId,
              transform: (m) => m.copyWith(
                id: currentAssistantId,
                language: resolvedLanguage,
                insufficientEvidence: insufficientEvidence,
                modelUsed: modelUsed,
              ),
            );
          case ChatStreamToken():
            contentBuffer.write(event.delta);
            _updateAssistantMessage(
              matchId: tempAssistantId,
              fallbackId: currentAssistantId,
              transform: (m) => m.copyWith(
                content: contentBuffer.toString(),
              ),
            );
          case ChatStreamCitations():
            currentCitations = event.citations;
            currentRelated = event.relatedInstruments;
            _updateAssistantMessage(
              matchId: tempAssistantId,
              fallbackId: currentAssistantId,
              transform: (m) => m.copyWith(
                citations: currentCitations,
                relatedInstruments: currentRelated,
              ),
            );
          case ChatStreamDone():
            final doneMsg = event.assistantMessage.copyWith(
              citations: currentCitations.isNotEmpty
                  ? currentCitations
                  : event.assistantMessage.citations,
              relatedInstruments: currentRelated,
              isStreaming: false,
              insufficientEvidence: insufficientEvidence,
            );
            _updateAssistantMessage(
              matchId: tempAssistantId,
              fallbackId: currentAssistantId,
              transform: (_) => doneMsg,
            );
            state = state.copyWith(
              isStreaming: false,
              suggestedFollowUps: _buildSuggestedFollowUps(resolvedLanguage),
            );
          case ChatStreamError():
            _updateAssistantMessage(
              matchId: tempAssistantId,
              fallbackId: currentAssistantId,
              transform: (m) => m.copyWith(
                isStreaming: false,
                content: contentBuffer.isEmpty
                    ? 'Unable to complete response: ${event.message}'
                    : contentBuffer.toString(),
              ),
            );
            state = state.copyWith(
              isStreaming: false,
              errorMessage: event.message,
            );
        }
      },
      onError: (Object err) {
        final msg = err is ApiException ? err.message : err.toString();
        _updateAssistantMessage(
          matchId: tempAssistantId,
          fallbackId: currentAssistantId,
          transform: (m) => m.copyWith(
            isStreaming: false,
            content: contentBuffer.isEmpty
                ? 'Connection interrupted while streaming.'
                : contentBuffer.toString(),
          ),
        );
        state = state.copyWith(isStreaming: false, errorMessage: msg);
        if (!completer.isCompleted) completer.complete();
      },
      onDone: () {
        if (state.isStreaming) {
          _updateAssistantMessage(
            matchId: tempAssistantId,
            fallbackId: currentAssistantId,
            transform: (m) => m.copyWith(isStreaming: false),
          );
          state = state.copyWith(isStreaming: false);
        }
        if (!completer.isCompleted) completer.complete();
      },
      cancelOnError: true,
    );

    await completer.future;
  }

  void stopGeneration() {
    _activeCancelToken?.cancel('User stopped generation');
    _streamSub?.cancel();
    _activeCancelToken = null;
    _streamSub = null;
    final updated = state.messages
        .map((m) => m.isStreaming ? m.copyWith(isStreaming: false) : m)
        .toList(growable: false);
    state = state.copyWith(messages: updated, isStreaming: false);
  }

  Future<void> regenerateLast() async {
    if (state.isStreaming) return;
    String? prompt = _lastUserPrompt;
    if (prompt == null) {
      for (final msg in state.messages.reversed) {
        if (msg.isUser) {
          prompt = msg.content;
          break;
        }
      }
    }
    if (prompt == null || prompt.trim().isEmpty) return;
    await sendMessage(prompt);
  }

  Future<void> submitFeedback({
    required String messageId,
    required String rating,
    String? comment,
  }) async {
    await _repository.submitFeedback(
      sessionId: sessionId,
      messageId: messageId,
      rating: rating,
      comment: comment,
    );
    final updated = state.messages
        .map(
          (m) => m.id == messageId ? m.copyWith(feedbackRating: rating) : m,
        )
        .toList(growable: false);
    state = state.copyWith(messages: updated);
  }

  void _updateAssistantMessage({
    required String matchId,
    required String fallbackId,
    required ChatMessage Function(ChatMessage) transform,
  }) {
    final updated = state.messages.map((m) {
      if (m.id == matchId || m.id == fallbackId) {
        return transform(m);
      }
      return m;
    }).toList(growable: false);
    state = state.copyWith(messages: updated);
  }

  List<String> _buildSuggestedFollowUps(String language) {
    if (language == 'ml') {
      return const [
        'ഈ വ്യവസ്ഥയ്ക്ക് ഏതെങ്കിലും ഭേദഗതികൾ ഉണ്ടോ?',
        'ഇതിന്റെ പ്രാബല്യ തീയതിയും അപവാദങ്ങളും വ്യക്തമാക്കാമോ?',
      ];
    }
    return const [
      'Are there any amendments or special orders affecting this?',
      'What exceptions or effective dates apply?',
    ];
  }

  @override
  void dispose() {
    _activeCancelToken?.cancel();
    _streamSub?.cancel();
    super.dispose();
  }
}

final chatRoomProvider = StateNotifierProvider.autoDispose
    .family<ChatRoomController, ChatRoomState, String>((ref, sessionId) {
  return ChatRoomController(
    repository: ref.watch(chatRepositoryProvider),
    sessionId: sessionId,
  );
});
