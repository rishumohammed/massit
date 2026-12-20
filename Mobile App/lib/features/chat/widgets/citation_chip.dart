import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../domain/models/chat.dart';

/// Compact verifiable citation card/chip (Section 7.5 & 8.4.5).
/// Tapping opens the source PDF at the cited page (or shows a safe revoked state).
class CitationChip extends StatelessWidget {
  const CitationChip({
    super.key,
    required this.citation,
    required this.onTap,
  });

  final MessageCitation citation;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final revoked = citation.accessRevoked;
    final accent = revoked ? AppColors.warning : theme.colorScheme.primary;

    final metadataParts = <String>[
      if (citation.versionNumber != null) 'v${citation.versionNumber}',
      if (citation.sectionRef != null) citation.sectionRef!,
      if (citation.pageNumber != null) 'p. ${citation.pageNumber}',
    ];

    return Semantics(
      button: true,
      label:
          'Source ${citation.titleLabel} ${metadataParts.join(' ')}. ${revoked ? 'Access revoked' : 'Tap to open PDF'}',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppSpacing.radiusSm),
        child: Container(
          constraints: const BoxConstraints(maxWidth: 260),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.sm,
            vertical: AppSpacing.xs,
          ),
          decoration: BoxDecoration(
            color: revoked
                ? AppColors.warningSoft
                : accent.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(AppSpacing.radiusSm),
            border: Border.all(
              color: accent.withValues(alpha: 0.35),
              width: 0.8,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    revoked
                        ? Icons.lock_outline_rounded
                        : Icons.article_outlined,
                    size: 14,
                    color: accent,
                  ),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(
                      citation.titleLabel,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: accent,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
              if (metadataParts.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  revoked
                      ? 'Source access revoked'
                      : metadataParts.join(' · '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(fontSize: 11.5),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
