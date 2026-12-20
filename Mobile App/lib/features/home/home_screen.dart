import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/status_badge.dart';
import '../auth/auth_controller.dart';
import '../chat/chat_providers.dart';
import '../chat/chat_screen.dart';
import '../chat/new_conversation_screen.dart';
import '../documents/document_detail_screen.dart';
import '../documents/document_providers.dart';

/// Home screen (Screen 3 of Section 8.1) prioritizing starting a grounded
/// English/Malayalam question, resuming recent chats, and browsing recent docs.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({
    super.key,
    required this.onOpenLibrary,
    required this.onOpenHistory,
  });

  final VoidCallback onOpenLibrary;
  final VoidCallback onOpenHistory;

  static const List<({String label, String prompt, String lang})>
      _quickPrompts = [
    (
      label: 'Current setback rules',
      prompt: 'What are the currently applicable setback requirements?',
      lang: 'en',
    ),
    (
      label: 'Amendments & special orders',
      prompt: 'Which recent amendments or special orders apply to my documents?',
      lang: 'en',
    ),
    (
      label: 'മലയാളത്തിൽ ചോദിക്കുക',
      prompt: 'നിലവിലെ കെട്ടിട നിർമ്മാണ ചട്ടങ്ങൾ എന്തൊക്കെയാണ്?',
      lang: 'ml',
    ),
  ];

  Future<void> _startPrompt(
    BuildContext context,
    WidgetRef ref,
    String prompt,
    String lang,
  ) async {
    final session = await ref
        .read(chatSessionsProvider.notifier)
        .createSession(title: prompt, language: lang);
    if (!context.mounted) return;
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => ChatScreen(
          sessionId: session.id,
          initialTitle: session.displayTitle,
          initialPrompt: prompt,
          initialLanguage: lang,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final user = ref.watch(authControllerProvider).user;
    final sessionsAsync = ref.watch(chatSessionsProvider);
    final docsAsync = ref.watch(authorizedDocumentsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Assistant'),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(chatSessionsProvider);
          ref.invalidate(authorizedDocumentsProvider);
        },
        child: ListView(
          padding: const EdgeInsets.all(AppSpacing.md),
          children: [
            Text(
              user != null && user.fullName.isNotEmpty
                  ? 'Welcome, ${user.fullName}'
                  : 'Welcome',
              style: theme.textTheme.headlineMedium,
            ),
            const SizedBox(height: AppSpacing.xxs),
            Text(
              'Ask questions grounded strictly in your permitted documents.',
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: AppSpacing.md),
            AppCard(
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => const NewConversationScreen(),
                  ),
                );
              },
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: theme.colorScheme.primary.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(AppSpacing.radiusMd),
                    ),
                    child: Icon(
                      Icons.chat_bubble_outline_rounded,
                      color: theme.colorScheme.primary,
                    ),
                  ),
                  const SizedBox(width: AppSpacing.md),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Start a new conversation',
                          style: theme.textTheme.titleMedium,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Ask in English or Malayalam with source citations',
                          style: theme.textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.arrow_forward_ios_rounded, size: 16),
                ],
              ),
            ),
            const SizedBox(height: AppSpacing.lg),
            Text('Suggested Questions', style: theme.textTheme.titleMedium),
            const SizedBox(height: AppSpacing.xs),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: _quickPrompts
                  .map(
                    (item) => ActionChip(
                      avatar: Icon(
                        item.lang == 'ml'
                            ? Icons.translate_rounded
                            : Icons.auto_awesome_outlined,
                        size: 16,
                      ),
                      label: Text(item.label),
                      onPressed: () =>
                          _startPrompt(context, ref, item.prompt, item.lang),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: AppSpacing.lg),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('Recent Conversations', style: theme.textTheme.titleMedium),
                TextButton(
                  onPressed: onOpenHistory,
                  child: const Text('See all'),
                ),
              ],
            ),
            sessionsAsync.when(
              loading: () => const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Center(child: CircularProgressIndicator()),
              ),
              error: (err, _) => AppCard(
                child: Text(
                  'Unable to load recent conversations.',
                  style: theme.textTheme.bodySmall,
                ),
              ),
              data: (sessions) {
                if (sessions.isEmpty) {
                  return AppCard(
                    child: Text(
                      'No conversations yet. Start a new question above.',
                      style: theme.textTheme.bodySmall,
                    ),
                  );
                }
                return Column(
                  children: sessions.take(3).map((s) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: AppCard(
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => ChatScreen(
                                sessionId: s.id,
                                initialTitle: s.displayTitle,
                                initialLanguage: s.language,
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
                                    s.displayTitle,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: theme.textTheme.titleMedium,
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Language: ${s.language.toUpperCase()}',
                                    style: theme.textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            const Icon(Icons.chevron_right_rounded),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                );
              },
            ),
            const SizedBox(height: AppSpacing.lg),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('Permitted Documents', style: theme.textTheme.titleMedium),
                TextButton(
                  onPressed: onOpenLibrary,
                  child: const Text('Browse library'),
                ),
              ],
            ),
            docsAsync.when(
              loading: () => const Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Center(child: CircularProgressIndicator()),
              ),
              error: (_, __) => AppCard(
                child: Text(
                  'Unable to load permitted documents.',
                  style: theme.textTheme.bodySmall,
                ),
              ),
              data: (docs) {
                if (docs.isEmpty) {
                  return AppCard(
                    child: Text(
                      'No documents assigned to your account.',
                      style: theme.textTheme.bodySmall,
                    ),
                  );
                }
                return Column(
                  children: docs.take(3).map((doc) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                      child: AppCard(
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => DocumentDetailScreen(
                                documentId: doc.id,
                                initialTitle: doc.title,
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
                                    doc.title,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: theme.textTheme.titleMedium,
                                  ),
                                  if (doc.referenceNumber != null)
                                    Text(
                                      doc.referenceNumber!,
                                      style: theme.textTheme.bodySmall,
                                    ),
                                ],
                              ),
                            ),
                            StatusBadge(
                              label: doc.language.toUpperCase(),
                              tone: BadgeTone.info,
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
