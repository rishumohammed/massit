import 'package:flutter/material.dart';

import '../../../core/theme/app_spacing.dart';
import '../../../core/widgets/highlighted_text.dart';
import '../../../core/widgets/status_badge.dart';
import '../../../domain/models/document.dart';

/// Renders an extracted PDF table as a clean, horizontally scrollable digital table.
class DigitalTableCard extends StatelessWidget {
  const DigitalTableCard({
    super.key,
    required this.table,
    required this.fontScale,
    this.searchQuery = '',
    this.isActiveMatch = false,
  });

  final DigitalTablePayload table;
  final double fontScale;
  final String searchQuery;
  final bool isActiveMatch;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final baseBody = theme.textTheme.bodyMedium?.copyWith(
      fontSize: 13.5 * fontScale,
      height: 1.4,
    );
    final headerStyle = theme.textTheme.labelLarge?.copyWith(
      fontSize: 13.5 * fontScale,
    );

    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(AppSpacing.radiusMd),
        border: Border.all(
          color: isActiveMatch
              ? theme.colorScheme.primary
              : theme.dividerColor.withValues(alpha: 0.8),
          width: isActiveMatch ? 1.5 : 0.9,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.md,
              vertical: AppSpacing.sm,
            ),
            color: theme.colorScheme.surfaceContainerHighest
                .withValues(alpha: 0.65),
            child: Row(
              children: [
                Icon(
                  Icons.table_chart_outlined,
                  size: 18,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: AppSpacing.xs),
                Expanded(
                  child: HighlightedText(
                    text: table.title ?? 'Table ${table.tableIndex + 1}',
                    query: searchQuery,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontSize: 14.5 * fontScale,
                    ),
                    selectable: false,
                  ),
                ),
                if (table.units != null && table.units!.isNotEmpty) ...[
                  const SizedBox(width: AppSpacing.xs),
                  StatusBadge(
                    label: table.units!,
                    tone: BadgeTone.info,
                  ),
                ],
                const SizedBox(width: AppSpacing.xs),
                StatusBadge(
                  label: 'p. ${table.pageNumber}',
                  tone: BadgeTone.neutral,
                ),
              ],
            ),
          ),
          if (table.headers.isNotEmpty || table.rows.isNotEmpty)
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minWidth: MediaQuery.sizeOf(context).width - 36,
                ),
                child: Table(
                  defaultColumnWidth: const IntrinsicColumnWidth(),
                  border: TableBorder(
                    horizontalInside: BorderSide(
                      color: theme.dividerColor.withValues(alpha: 0.45),
                    ),
                    verticalInside: BorderSide(
                      color: theme.dividerColor.withValues(alpha: 0.35),
                    ),
                  ),
                  children: [
                    if (table.headers.isNotEmpty)
                      TableRow(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.primary
                              .withValues(alpha: 0.08),
                        ),
                        children: table.headers
                            .map(
                              (h) => Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AppSpacing.sm,
                                  vertical: AppSpacing.xs,
                                ),
                                child: HighlightedText(
                                  text: h,
                                  query: searchQuery,
                                  style: headerStyle,
                                  selectable: false,
                                ),
                              ),
                            )
                            .toList(growable: false),
                      ),
                    for (int r = 0; r < table.rows.length; r++)
                      TableRow(
                        decoration: BoxDecoration(
                          color: r.isOdd
                              ? theme.colorScheme.surfaceContainerHighest
                                  .withValues(alpha: 0.25)
                              : null,
                        ),
                        children: _normalizedRowCells(
                          table.rows[r],
                          table.headers.isNotEmpty
                              ? table.headers.length
                              : table.rows[r].length,
                        )
                            .map(
                              (cell) => Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AppSpacing.sm,
                                  vertical: AppSpacing.xs,
                                ),
                                child: HighlightedText(
                                  text: cell,
                                  query: searchQuery,
                                  style: baseBody,
                                  selectable: false,
                                ),
                              ),
                            )
                            .toList(growable: false),
                      ),
                  ],
                ),
              ),
            ),
          if (table.footnotes != null && table.footnotes!.isNotEmpty)
            Container(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
                vertical: AppSpacing.xs,
              ),
              decoration: BoxDecoration(
                border: Border(
                  top: BorderSide(
                    color: theme.dividerColor.withValues(alpha: 0.5),
                  ),
                ),
              ),
              child: HighlightedText(
                text: table.footnotes!,
                query: searchQuery,
                style: theme.textTheme.bodySmall?.copyWith(
                  fontSize: 12.5 * fontScale,
                  fontStyle: FontStyle.italic,
                ),
                selectable: false,
              ),
            ),
        ],
      ),
    );
  }

  List<String> _normalizedRowCells(List<String> row, int colCount) {
    if (row.length == colCount) return row;
    if (row.length > colCount) return row.take(colCount).toList(growable: false);
    return [
      ...row,
      for (int i = row.length; i < colCount; i++) '',
    ];
  }
}

