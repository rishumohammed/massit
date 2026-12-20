import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/status_badge.dart';
import 'chat_providers.dart';
import 'chat_screen.dart';
import 'new_conversation_screen.dart';

/// Conversation History screen (Screen 6 of Section 8.1).
class ConversationHistoryScreen extends ConsumerWidget {
  const ConversationHistoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final sessionsAsync = ref.watch(chatSessionsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Conversations'),
        actions: [
          IconButton(
            tooltip: 'New conversation',
            icon: const Icon(Icons.add_comment_outlined),
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const NewConversationScreen(),
                ),
              );
            },
          ),
        ],
      ),
      body: sessionsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) {
          final apiErr = err is ApiException ? err : null;
          return ErrorStateView(
            title: 'Unable to Load History',
            message: apiErr?.message ?? err.toString(),
            onRetry: () => ref.read(chatSessionsProvider.notifier).refresh(),
          );
        },
        data: (sessions) {
          if (sessions.isEmpty) {
            return EmptyStateView(
              icon: Icons.forum_outlined,
              title: 'No Conversations Yet',
              subtitle:
                  'Start a conversation to ask grounded questions in English or Malayalam.',
              actionLabel: 'New Conversation',
              onAction: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const NewConversationScreen(),
                  ),
                );
              },
            );
          }

          return RefreshIndicator(
            onRefresh: () => ref.read(chatSessionsProvider.notifier).refresh(),
            child: ListView.separated(
              padding: const EdgeInsets.all(AppSpacing.md),
              itemCount: sessions.length,
              separatorBuilder: (_, __) =>
                  const SizedBox(height: AppSpacing.sm),
              itemBuilder: (context, index) {
                final session = sessions[index];
                return AppCard(
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => ChatScreen(
                          sessionId: session.id,
                          initialTitle: session.displayTitle,
                          initialLanguage: session.language,
                        ),
                      ),
                    );
                  },
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              session.displayTitle,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.titleMedium,
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Row(
                              children: [
                                StatusBadge(
                                  label: session.language == 'ml'
                                      ? 'Malayalam'
                                      : session.language == 'mixed'
                                          ? 'Bilingual'
                                          : 'English',
                                  tone: BadgeTone.info,
                                  icon: Icons.translate_rounded,
                                ),
                                if (session.updatedAt.isNotEmpty) ...[
                                  const SizedBox(width: AppSpacing.xs),
                                  Text(
                                    session.updatedAt.split('T').first,
                                    style: theme.textTheme.bodySmall,
                                  ),
                                ],
                              ],
                            ),
                          ],
                        ),
                      ),
                      const Icon(Icons.chevron_right_rounded),
                    ],
                  ),
                );
              },
            ),
          );
        },
      ),
    );
  }
}
