import 'package:flutter/material.dart';

import '../../../core/theme/app_spacing.dart';

/// Horizontal suggested follow-up questions bar (Section 8.2).
class SuggestedQuestionsBar extends StatelessWidget {
  const SuggestedQuestionsBar({
    super.key,
    required this.questions,
    required this.onSelected,
  });

  final List<String> questions;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    if (questions.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: 44,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
        itemCount: questions.length,
        separatorBuilder: (_, __) => const SizedBox(width: AppSpacing.xs),
        itemBuilder: (context, index) {
          final q = questions[index];
          return ActionChip(
            avatar: const Icon(Icons.auto_awesome_outlined, size: 15),
            label: Text(q),
            onPressed: () => onSelected(q),
          );
        },
      ),
    );
  }
}
