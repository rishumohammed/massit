import 'package:flutter/material.dart';

import '../theme/app_colors.dart';

/// Renders selectable text with case-insensitive inline highlights for search queries.
class HighlightedText extends StatelessWidget {
  const HighlightedText({
    super.key,
    required this.text,
    required this.query,
    this.style,
    this.selectable = true,
    this.isActiveBlock = false,
    this.maxLines,
    this.overflow,
  });

  final String text;
  final String query;
  final TextStyle? style;
  final bool selectable;
  final bool isActiveBlock;
  final int? maxLines;
  final TextOverflow? overflow;

  @override
  Widget build(BuildContext context) {
    final trimmedQuery = query.trim();
    final effectiveStyle = style ?? Theme.of(context).textTheme.bodyLarge;

    if (trimmedQuery.isEmpty) {
      if (selectable) {
        return SelectableText(text, style: effectiveStyle);
      }
      return Text(
        text,
        style: effectiveStyle,
        maxLines: maxLines,
        overflow: overflow,
      );
    }

    final isDark = Theme.of(context).brightness == Brightness.dark;
    final fillColor = isActiveBlock
        ? (isDark
            ? AppColors.highlightActiveDark
            : AppColors.highlightActiveLight)
        : (isDark
            ? AppColors.highlightFillDark
            : AppColors.highlightFillLight);

    final spans = _buildHighlightedSpans(
      text: text,
      query: trimmedQuery,
      baseStyle: effectiveStyle,
      highlightColor: fillColor,
    );

    if (selectable) {
      return SelectableText.rich(TextSpan(children: spans));
    }
    return Text.rich(
      TextSpan(children: spans),
      maxLines: maxLines,
      overflow: overflow ?? TextOverflow.clip,
    );
  }

  static List<TextSpan> _buildHighlightedSpans({
    required String text,
    required String query,
    TextStyle? baseStyle,
    required Color highlightColor,
  }) {
    final lowerText = text.toLowerCase();
    final lowerQuery = query.toLowerCase();
    final spans = <TextSpan>[];
    int start = 0;

    while (true) {
      final idx = lowerText.indexOf(lowerQuery, start);
      if (idx == -1) {
        if (start < text.length) {
          spans.add(TextSpan(text: text.substring(start), style: baseStyle));
        }
        break;
      }
      if (idx > start) {
        spans.add(TextSpan(text: text.substring(start, idx), style: baseStyle));
      }
      spans.add(
        TextSpan(
          text: text.substring(idx, idx + query.length),
          style: (baseStyle ?? const TextStyle()).copyWith(
            backgroundColor: highlightColor,
            fontWeight: FontWeight.w700,
          ),
        ),
      );
      start = idx + query.length;
    }

    return spans;
  }
}

