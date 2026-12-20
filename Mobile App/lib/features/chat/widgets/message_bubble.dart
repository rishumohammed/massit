import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../domain/models/chat.dart';
import 'citation_chip.dart';

/// Renders a user or assistant message with Markdown, streaming indicator,
/// clear insufficient-evidence / no-answer state, verifiable citation chips,
/// copy/share, regenerate, and helpful/unhelpful feedback (Sections 7.3 & 8.2).
class MessageBubble extends StatelessWidget {
  const MessageBubble({
    super.key,
    required this.message,
    required this.onCitationTap,
    required this.onFeedback,
    this.onRegenerate,
  });

  final ChatMessage message;
  final ValueChanged<MessageCitation> onCitationTap;
  final ValueChanged<String> onFeedback; // 'helpful' | 'unhelpful'
  final VoidCallback? onRegenerate;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (message.isUser) {
      return Align(
        alignment: Alignment.centerRight,
        child: Container(
          constraints: BoxConstraints(
            maxWidth: MediaQuery.sizeOf(context).width * 0.78,
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            color: theme.colorScheme.primary,
            borderRadius: BorderRadius.circular(AppSpacing.radiusLg),
          ),
          child: Text(
            message.content,
            style: theme.textTheme.bodyLarge?.copyWith(color: Colors.white),
          ),
        ),
      );
    }

    // Assistant answer: content-first full-width card per Section 8.4.6
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(AppSpacing.radiusMd),
        border: Border.all(
          color: message.insufficientEvidence
              ? AppColors.warning.withValues(alpha: 0.6)
              : theme.dividerColor.withValues(alpha: 0.6),
          width: 0.9,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.auto_awesome_rounded,
                size: 16,
                color: theme.colorScheme.primary,
              ),
              const SizedBox(width: 6),
              Text('Assistant', style: theme.textTheme.labelLarge),
              const SizedBox(width: AppSpacing.xs),
              if (message.isStreaming)
                const StatusBadge(
                  label: 'Generating…',
                  tone: BadgeTone.info,
                  icon: Icons.sync_rounded,
                )
              else if (message.insufficientEvidence)
                const StatusBadge(
                  label: 'Insufficient source evidence',
                  tone: BadgeTone.warning,
                  icon: Icons.info_outline_rounded,
                ),
            ],
          ),
          if (message.insufficientEvidence && !message.isStreaming) ...[
            const SizedBox(height: AppSpacing.xs),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(AppSpacing.xs),
              decoration: BoxDecoration(
                color: AppColors.warningSoft,
                borderRadius: BorderRadius.circular(AppSpacing.radiusSm),
              ),
              child: Text(
                'No reliable answer found in your permitted documents. No provisions or values have been fabricated.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: AppColors.warning,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.sm),
          if (message.content.isEmpty && message.isStreaming)
            Row(
              children: [
                const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
                const SizedBox(width: AppSpacing.xs),
                Text(
                  'Retrieving verified provisions…',
                  style: theme.textTheme.bodySmall,
                ),
              ],
            )
          else
            MarkdownBody(
              data: message.content,
              selectable: true,
              styleSheet: MarkdownStyleSheet.fromTheme(theme).copyWith(
                p: theme.textTheme.bodyLarge,
                listBullet: theme.textTheme.bodyLarge,
                strong: theme.textTheme.bodyLarge?.copyWith(
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          if (message.citations.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Text('Sources', style: theme.textTheme.labelMedium),
            const SizedBox(height: AppSpacing.xs),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: message.citations
                  .map(
                    (c) => CitationChip(
                      citation: c,
                      onTap: () => onCitationTap(c),
                    ),
                  )
                  .toList(),
            ),
          ],
          if (!message.isStreaming && message.content.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Divider(color: theme.dividerColor.withValues(alpha: 0.5)),
            const SizedBox(height: AppSpacing.xxs),
            Row(
              children: [
                IconButton(
                  tooltip: 'Copy answer',
                  iconSize: 18,
                  onPressed: () async {
                    await Clipboard.setData(
                      ClipboardData(text: message.content),
                    );
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Answer copied')),
                      );
                    }
                  },
                  icon: const Icon(Icons.copy_rounded),
                ),
                IconButton(
                  tooltip: 'Share answer',
                  iconSize: 18,
                  onPressed: () {
                    Share.share(message.content);
                  },
                  icon: const Icon(Icons.ios_share_rounded),
                ),
                if (onRegenerate != null)
                  IconButton(
                    tooltip: 'Regenerate response',
                    iconSize: 18,
                    onPressed: onRegenerate,
                    icon: const Icon(Icons.refresh_rounded),
                  ),
                const Spacer(),
                IconButton(
                  tooltip: 'Helpful',
                  iconSize: 18,
                  color: message.feedbackRating == 'helpful'
                      ? AppColors.success
                      : null,
                  onPressed: () => onFeedback('helpful'),
                  icon: Icon(
                    message.feedbackRating == 'helpful'
                        ? Icons.thumb_up_rounded
                        : Icons.thumb_up_outlined,
                  ),
                ),
                IconButton(
                  tooltip: 'Not helpful',
                  iconSize: 18,
                  color: message.feedbackRating == 'unhelpful'
                      ? AppColors.error
                      : null,
                  onPressed: () => onFeedback('unhelpful'),
                  icon: Icon(
                    message.feedbackRating == 'unhelpful'
                        ? Icons.thumb_down_rounded
                        : Icons.thumb_down_outlined,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
