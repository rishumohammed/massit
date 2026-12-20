import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_colors.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../domain/models/chat.dart';
import '../documents/pdf_viewer_screen.dart';
import 'chat_providers.dart';
import 'widgets/message_bubble.dart';
import 'widgets/suggested_questions_bar.dart';

/// AI Document Chat screen (Screen 5 of Section 8.1 & Section 8.2).
class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({
    super.key,
    required this.sessionId,
    this.initialTitle,
    this.initialPrompt,
    this.initialLanguage = 'en',
  });

  final String sessionId;
  final String? initialTitle;
  final String? initialPrompt;
  final String initialLanguage;

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _inputController = TextEditingController();
  final _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final ctrl = ref.read(chatRoomProvider(widget.sessionId).notifier);
      ctrl.setLanguage(widget.initialLanguage);
      await ctrl.loadSession();
      if (widget.initialPrompt != null &&
          widget.initialPrompt!.trim().isNotEmpty) {
        await ctrl.sendMessage(widget.initialPrompt!);
      }
    });
  }

  @override
  void dispose() {
    _inputController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _send() {
    final text = _inputController.text.trim();
    if (text.isEmpty) return;
    _inputController.clear();
    ref.read(chatRoomProvider(widget.sessionId).notifier).sendMessage(text);
    _scrollToBottom();
  }

  void _scrollToBottom() {
    Future.delayed(const Duration(milliseconds: 120), () {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _openCitation(MessageCitation citation) {
    if (citation.accessRevoked) {
      showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Source Access Revoked'),
          content: const Text(
            'Your account no longer has permission to view this cited document.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('OK'),
            ),
          ],
        ),
      );
      return;
    }

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => PdfViewerScreen(
          documentId: citation.documentId,
          documentTitle: citation.titleLabel,
          initialPage: citation.pageNumber ?? 1,
          sectionLabel: citation.sectionRef,
        ),
      ),
    );
  }

  Future<void> _pickAsOfDate(ChatRoomState state) async {
    final now = DateTime.now();
    final initial = state.asOfDate != null
        ? DateTime.tryParse(state.asOfDate!) ?? now
        : now;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(1980),
      lastDate: DateTime(now.year + 2),
    );
    if (picked != null) {
      final iso =
          '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
      ref.read(chatRoomProvider(widget.sessionId).notifier).setAsOfDate(iso);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final state = ref.watch(chatRoomProvider(widget.sessionId));
    final ctrl = ref.read(chatRoomProvider(widget.sessionId).notifier);

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              state.session?.displayTitle ??
                  widget.initialTitle ??
                  'Document Chat',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleMedium,
            ),
            Text(
              state.asOfDate != null
                  ? '${state.language.toUpperCase()} · As of ${state.asOfDate}'
                  : 'Language: ${state.language == 'ml' ? 'Malayalam' : 'English'}',
              style: theme.textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: state.asOfDate != null
                ? 'Clear as-of date filter'
                : 'Select applicable date',
            icon: Icon(
              state.asOfDate != null
                  ? Icons.event_available_rounded
                  : Icons.calendar_today_outlined,
            ),
            onPressed: () {
              if (state.asOfDate != null) {
                ctrl.setAsOfDate(null);
              } else {
                _pickAsOfDate(state);
              }
            },
          ),
          PopupMenuButton<String>(
            tooltip: 'Conversation language',
            icon: const Icon(Icons.translate_rounded),
            onSelected: ctrl.setLanguage,
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'en', child: Text('English')),
              PopupMenuItem(value: 'ml', child: Text('Malayalam (മലയാളം)')),
              PopupMenuItem(value: 'mixed', child: Text('Bilingual (EN + ML)')),
            ],
          ),
        ],
      ),
      body: Column(
        children: [
          if (state.errorMessage != null)
            Container(
              width: double.infinity,
              color: AppColors.errorSoft,
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.xs,
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.error_outline_rounded,
                    size: 16,
                    color: AppColors.error,
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  Expanded(
                    child: Text(
                      state.errorMessage!,
                      style: theme.textTheme.bodySmall
                          ?.copyWith(color: AppColors.error),
                    ),
                  ),
                ],
              ),
            ),
          Expanded(
            child: state.isLoading
                ? const Center(child: CircularProgressIndicator())
                : state.messages.isEmpty && state.errorMessage != null
                    ? ErrorStateView(
                        title: 'Unable to Load Chat',
                        message: state.errorMessage!,
                        onRetry: ctrl.loadSession,
                      )
                    : state.messages.isEmpty
                        ? EmptyStateView(
                            icon: Icons.chat_bubble_outline_rounded,
                            title: 'Ask a Document Question',
                            subtitle:
                                'Questions are answered only from your permitted documents with page citations.',
                          )
                        : ListView.separated(
                            controller: _scrollController,
                            padding: const EdgeInsets.all(AppSpacing.md),
                            itemCount: state.messages.length,
                            separatorBuilder: (_, __) =>
                                const SizedBox(height: AppSpacing.md),
                            itemBuilder: (context, index) {
                              final msg = state.messages[index];
                              final isLastAssistant = msg.isAssistant &&
                                  index == state.messages.length - 1;
                              return MessageBubble(
                                message: msg,
                                onCitationTap: _openCitation,
                                onRegenerate:
                                    isLastAssistant && !state.isStreaming
                                        ? ctrl.regenerateLast
                                        : null,
                                onFeedback: (rating) {
                                  ctrl.submitFeedback(
                                    messageId: msg.id,
                                    rating: rating,
                                  );
                                },
                              );
                            },
                          ),
          ),
          if (!state.isStreaming && state.suggestedFollowUps.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: SuggestedQuestionsBar(
                questions: state.suggestedFollowUps,
                onSelected: (q) {
                  ctrl.sendMessage(q);
                  _scrollToBottom();
                },
              ),
            ),
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.sm,
              ),
              decoration: BoxDecoration(
                color: theme.colorScheme.surface,
                border: Border(
                  top: BorderSide(color: theme.dividerColor, width: 0.6),
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: TextField(
                      key: const Key('chat_input_field'),
                      controller: _inputController,
                      minLines: 1,
                      maxLines: 4,
                      enabled: !state.isStreaming,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: InputDecoration(
                        hintText: state.language == 'ml'
                            ? 'ചോദ്യം ചോദിക്കുക…'
                            : 'Ask about a provision or date…',
                      ),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  if (state.isStreaming)
                    IconButton.filled(
                      key: const Key('chat_stop_button'),
                      tooltip: 'Stop generating',
                      style: IconButton.styleFrom(
                        backgroundColor: AppColors.error,
                        foregroundColor: Colors.white,
                        minimumSize: const Size(48, 48),
                      ),
                      onPressed: ctrl.stopGeneration,
                      icon: const Icon(Icons.stop_rounded),
                    )
                  else
                    IconButton.filled(
                      key: const Key('chat_send_button'),
                      tooltip: 'Send question',
                      style: IconButton.styleFrom(
                        backgroundColor: theme.colorScheme.primary,
                        foregroundColor: Colors.white,
                        minimumSize: const Size(48, 48),
                      ),
                      onPressed: _send,
                      icon: const Icon(Icons.arrow_upward_rounded),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
