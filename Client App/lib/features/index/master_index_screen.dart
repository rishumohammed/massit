import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../domain/models/document.dart';
import '../documents/document_providers.dart';
import '../reader/digital_reader_screen.dart';

enum IndexViewMode { byCategory, alphabetical }

/// App-Wide Master Index: groups permitted documents by Category or A-Z and
/// lets users expand any document's Chapter/Section TOC to jump straight in.
class MasterIndexScreen extends ConsumerStatefulWidget {
  const MasterIndexScreen({super.key});

  @override
  ConsumerState<MasterIndexScreen> createState() => _MasterIndexScreenState();
}

class _MasterIndexScreenState extends ConsumerState<MasterIndexScreen> {
  IndexViewMode _mode = IndexViewMode.byCategory;
  final Set<String> _expandedDocIds = <String>{};
  String? _selectedLetter;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final docsAsync = ref.watch(authorizedDocumentsProvider);
    final categoriesAsync = ref.watch(documentCategoriesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('App Index'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.xs,
              AppSpacing.md,
              AppSpacing.sm,
            ),
            child: SegmentedButton<IndexViewMode>(
              segments: const [
                ButtonSegment(
                  value: IndexViewMode.byCategory,
                  label: Text('By Category'),
                  icon: Icon(Icons.folder_copy_outlined, size: 17),
                ),
                ButtonSegment(
                  value: IndexViewMode.alphabetical,
                  label: Text('A–Z Directory'),
                  icon: Icon(Icons.sort_by_alpha_rounded, size: 17),
                ),
              ],
              selected: {_mode},
              onSelectionChanged: (sel) => setState(() {
                _mode = sel.first;
                _selectedLetter = null;
              }),
            ),
          ),
          Expanded(
            child: docsAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, _) {
                final apiErr = err is ApiException ? err : null;
                return ErrorStateView(
                  title: 'Unable to Build Index',
                  message: apiErr?.message ?? err.toString(),
                  onRetry: () => ref.invalidate(authorizedDocumentsProvider),
                );
              },
              data: (docs) {
                if (docs.isEmpty) {
                  return const EmptyStateView(
                    icon: Icons.format_list_bulleted_rounded,
                    title: 'Index is Empty',
                    subtitle:
                        'No documents are currently assigned to your account.',
                  );
                }

                if (_mode == IndexViewMode.byCategory) {
                  return _buildCategoryIndex(
                    context,
                    docs,
                    categoriesAsync.valueOrNull ?? const [],
                  );
                }
                return _buildAlphabeticalIndex(context, docs, theme);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCategoryIndex(
    BuildContext context,
    List<DocumentModel> docs,
    List<DocumentCategory> categories,
  ) {
    final theme = Theme.of(context);
    final catNames = <String, String>{
      for (final c in categories) c.id: c.name,
    };

    final grouped = <String, List<DocumentModel>>{};
    for (final doc in docs) {
      final label = doc.categoryId != null
          ? (catNames[doc.categoryId!] ?? 'Other Documents')
          : 'Uncategorized';
      grouped.putIfAbsent(label, () => <DocumentModel>[]).add(doc);
    }

    final groupKeys = grouped.keys.toList()..sort();

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(authorizedDocumentsProvider);
        ref.invalidate(documentCategoriesProvider);
      },
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.md,
          0,
          AppSpacing.md,
          AppSpacing.lg,
        ),
        itemCount: groupKeys.length,
        itemBuilder: (context, idx) {
          final groupTitle = groupKeys[idx];
          final groupDocs = [...grouped[groupTitle]!]
            ..sort((a, b) => a.title.compareTo(b.title));

          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(
                  top: AppSpacing.md,
                  bottom: AppSpacing.xs,
                ),
                child: Row(
                  children: [
                    Icon(
                      Icons.folder_outlined,
                      size: 18,
                      color: theme.colorScheme.primary,
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Expanded(
                      child: Text(
                        groupTitle,
                        style: theme.textTheme.titleMedium,
                      ),
                    ),
                    StatusBadge(
                      label: '${groupDocs.length}',
                      tone: BadgeTone.info,
                    ),
                  ],
                ),
              ),
              for (final doc in groupDocs) ...[
                _IndexDocumentTile(
                  doc: doc,
                  expanded: _expandedDocIds.contains(doc.id),
                  onToggleExpand: () => setState(() {
                    if (_expandedDocIds.contains(doc.id)) {
                      _expandedDocIds.remove(doc.id);
                    } else {
                      _expandedDocIds.add(doc.id);
                    }
                  }),
                ),
                const SizedBox(height: AppSpacing.xs),
              ],
            ],
          );
        },
      ),
    );
  }

  Widget _buildAlphabeticalIndex(
    BuildContext context,
    List<DocumentModel> docs,
    ThemeData theme,
  ) {
    final sorted = [...docs]..sort(
        (a, b) => a.title.toLowerCase().compareTo(b.title.toLowerCase()),
      );

    final letters = <String>{};
    for (final d in sorted) {
      final ch = d.title.trim().isNotEmpty
          ? d.title.trim()[0].toUpperCase()
          : '#';
      letters.add(RegExp(r'[A-Z]').hasMatch(ch) ? ch : '#');
    }
    final letterList = letters.toList()..sort();

    final visibleDocs = _selectedLetter == null
        ? sorted
        : sorted.where((d) {
            final ch = d.title.trim().isNotEmpty
                ? d.title.trim()[0].toUpperCase()
                : '#';
            final bucket = RegExp(r'[A-Z]').hasMatch(ch) ? ch : '#';
            return bucket == _selectedLetter;
          }).toList(growable: false);

    return Column(
      children: [
        SizedBox(
          height: 42,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            children: [
              ChoiceChip(
                label: const Text('All'),
                selected: _selectedLetter == null,
                onSelected: (_) => setState(() => _selectedLetter = null),
              ),
              for (final letter in letterList) ...[
                const SizedBox(width: AppSpacing.xs),
                ChoiceChip(
                  label: Text(letter),
                  selected: _selectedLetter == letter,
                  onSelected: (_) => setState(
                    () => _selectedLetter =
                        _selectedLetter == letter ? null : letter,
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.xs),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.xs,
              AppSpacing.md,
              AppSpacing.lg,
            ),
            itemCount: visibleDocs.length,
            separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.xs),
            itemBuilder: (context, idx) {
              final doc = visibleDocs[idx];
              return _IndexDocumentTile(
                doc: doc,
                expanded: _expandedDocIds.contains(doc.id),
                onToggleExpand: () => setState(() {
                  if (_expandedDocIds.contains(doc.id)) {
                    _expandedDocIds.remove(doc.id);
                  } else {
                    _expandedDocIds.add(doc.id);
                  }
                }),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _IndexDocumentTile extends ConsumerWidget {
  const _IndexDocumentTile({
    required this.doc,
    required this.expanded,
    required this.onToggleExpand,
  });

  final DocumentModel doc;
  final bool expanded;
  final VoidCallback onToggleExpand;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final indexAsync = expanded
        ? ref.watch(
            documentIndexProvider((documentId: doc.id, versionId: null)),
          )
        : null;

    return AppCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => DigitalReaderScreen(
                    documentId: doc.id,
                    initialTitle: doc.title,
                  ),
                ),
              );
            },
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.sm,
                AppSpacing.xs,
                AppSpacing.sm,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(doc.title, style: theme.textTheme.titleMedium),
                        if (doc.referenceNumber != null) ...[
                          const SizedBox(height: 2),
                          Text(
                            doc.referenceNumber!,
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                      ],
                    ),
                  ),
                  TextButton.icon(
                    key: Key('index_expand_${doc.id}'),
                    onPressed: onToggleExpand,
                    icon: Icon(
                      expanded
                          ? Icons.keyboard_arrow_up_rounded
                          : Icons.toc_rounded,
                      size: 18,
                    ),
                    label: Text(expanded ? 'Hide' : 'Index'),
                  ),
                ],
              ),
            ),
          ),
          if (expanded && indexAsync != null)
            Container(
              decoration: BoxDecoration(
                color: theme.colorScheme.surfaceContainerHighest
                    .withValues(alpha: 0.35),
                border: Border(
                  top: BorderSide(color: theme.dividerColor.withValues(alpha: 0.6)),
                ),
              ),
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.sm,
                vertical: AppSpacing.xs,
              ),
              child: indexAsync.when(
                loading: () => const Padding(
                  padding: EdgeInsets.all(AppSpacing.sm),
                  child: Center(
                    child: SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                  ),
                ),
                error: (err, _) => Padding(
                  padding: const EdgeInsets.all(AppSpacing.xs),
                  child: Text(
                    'Could not load document index: $err',
                    style: theme.textTheme.bodySmall,
                  ),
                ),
                data: (bundle) {
                  if (bundle.index.isEmpty) {
                    return Padding(
                      padding: const EdgeInsets.all(AppSpacing.xs),
                      child: Text(
                        'No section index extracted yet.',
                        style: theme.textTheme.bodySmall,
                      ),
                    );
                  }
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      for (final entry in bundle.index)
                        InkWell(
                          borderRadius:
                              BorderRadius.circular(AppSpacing.radiusSm),
                          onTap: () {
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => DigitalReaderScreen(
                                  documentId: doc.id,
                                  initialTitle: doc.title,
                                  initialAnchorId: entry.anchorId,
                                ),
                              ),
                            );
                          },
                          child: Padding(
                            padding: EdgeInsets.fromLTRB(
                              AppSpacing.xs + (entry.level - 1) * 12.0,
                              6,
                              AppSpacing.xs,
                              6,
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  entry.kind == 'chapter'
                                      ? Icons.bookmark_outline_rounded
                                      : entry.kind == 'table'
                                          ? Icons.table_chart_outlined
                                          : Icons.article_outlined,
                                  size: 15,
                                  color: theme.colorScheme.primary,
                                ),
                                const SizedBox(width: AppSpacing.xs),
                                Expanded(
                                  child: Text(
                                    entry.title,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: entry.level == 1
                                        ? theme.textTheme.labelLarge
                                        : theme.textTheme.bodySmall?.copyWith(
                                            color: theme
                                                .textTheme.bodyMedium?.color,
                                          ),
                                  ),
                                ),
                                Text(
                                  'p. ${entry.pageStart}',
                                  style: theme.textTheme.labelMedium,
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

