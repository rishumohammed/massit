import 'package:flutter/material.dart';

import '../theme/app_colors.dart';
import '../theme/app_spacing.dart';

enum BadgeTone { info, success, warning, error, neutral }

/// Semantic badge pairing an icon and label (never color alone, Section 8.4.8).
class StatusBadge extends StatelessWidget {
  const StatusBadge({
    super.key,
    required this.label,
    this.tone = BadgeTone.neutral,
    this.icon,
  });

  final String label;
  final BadgeTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final (fg, bg) = switch (tone) {
      BadgeTone.success => (AppColors.success, AppColors.successSoft),
      BadgeTone.warning => (AppColors.warning, AppColors.warningSoft),
      BadgeTone.error => (AppColors.error, AppColors.errorSoft),
      BadgeTone.info => (AppColors.info, AppColors.infoSoft),
      BadgeTone.neutral => (
          theme.textTheme.bodySmall?.color ?? AppColors.lightTextSecondary,
          theme.colorScheme.surfaceContainerHighest,
        ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xs,
        vertical: AppSpacing.xxs,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppSpacing.radiusSm),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: theme.textTheme.labelMedium?.copyWith(
              color: fg,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
