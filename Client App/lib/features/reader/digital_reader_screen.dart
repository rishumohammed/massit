import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/highlighted_text.dart';
import '../../core/widgets/status_badge.dart';
import '../../domain/models/document.dart';
import '../documents/document_providers.dart';
import '../settings/reader_preferences_controller.dart';
import 'widgets/digital_table_card.dart';

/// Digital Book / Manual Reader for a single document (converted text + tables).
class DigitalReaderScreen extends ConsumerStatefulWidget {
  const DigitalReaderScreen({
    super.key,
    required this.documentId,
    this.initialTitle,
    this.initialVersionId,
    this.initialAnchorId,
    this.initialSearchQuery,
  });

  final String documentId;
  final String? initialTitle;
  final String? initialVersionId;
  final String? initialAnchorId;
  final String? initialSearchQuery;

  @override
  ConsumerState<DigitalReaderScreen> createState() =>
      _DigitalReaderScreenState();
}

class _DigitalReaderScreenState extends ConsumerState<DigitalReaderScreen> {
  final ScrollController _scrollController = ScrollController();
  final TextEditingController _searchController = TextEditingController();
  final Map<String, GlobalKey> _blockKeys = {};

  String? _selectedVersionId;
  bool _showSearchBar = false;
  String _searchQuery = '';
  int _activeMatchCursor = 0;
  String? _activeAnchorId;
  bool _didApplyInitialJump = false;

  @override
  void initState() {
    super.initState();
    _selectedVersionId = widget.initialVersionId;
    if (widget.initialSearchQuery != null &&
        widget.initialSearchQuery!.trim().isNotEmpty) {
      _showSearchBar = true;
      _searchQuery = widget.initialSearchQuery!.trim();
      _searchController.text = _searchQuery;
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  GlobalKey _keyForAnchor(String anchorId) {
    return _blockKeys.putIfAbsent(anchorId, () => GlobalKey());
  }

  List<DigitalBlock> _matchedBlocks(List<DigitalBlock> blocks) {
    if (_searchQuery.trim().isEmpty) return const [];
    return blocks
        .where((b) => b.matchesQuery(_searchQuery))
        .toList(growable: false);
  }

  Future<void> _jumpToAnchor(
    String anchorId,
    List<DigitalBlock> blocks,
    String docTitle,
  ) async {
    final idx = blocks.indexWhere((b) => b.anchorId == anchorId);
    if (idx == -1) return;

    setState(() => _activeAnchorId = anchorId);
    ref.read(readerPreferencesProvider.notifier).recordReadingProgress(
          documentId: widget.documentId,
          documentTitle: docTitle,
          anchorId: anchorId,
        );

    final ctx = _blockKeys[anchorId]?.currentContext;
    if (ctx != null) {
      await Scrollable.ensureVisible(
        ctx,
        alignment: 0.05,
        duration: const Duration(milliseconds: 240),
        curve: Curves.easeOutCubic,
      );
      return;
    }

    if (_scrollController.hasClients && blocks.isNotEmpty) {
      final maxExtent = _scrollController.position.maxScrollExtent;
      final approxOffset = (idx / blocks.length) * maxExtent;
      _scrollController.jumpTo(approxOffset.clamp(0.0, maxExtent));
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final afterCtx = _blockKeys[anchorId]?.currentContext;
        if (afterCtx != null) {
          Scrollable.ensureVisible(
            afterCtx,
            alignment: 0.05,
            duration: const Duration(milliseconds: 180),
          );
        }
      });
    }
  }

  void _stepMatch(int delta, List<DigitalBlock> blocks, String docTitle) {
    final matches = _matchedBlocks(blocks);
    if (matches.isEmpty) return;
    final nextCursor = (_activeMatchCursor + delta) % matches.length;
    final normalized = nextCursor < 0 ? matches.length - 1 : nextCursor;
    setState(() => _activeMatchCursor = normalized);
    _jumpToAnchor(matches[normalized].anchorId, blocks, docTitle);
  }

  void _openTableOfContents(DigitalDocumentContentBundle bundle) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) {
        final theme = Theme.of(ctx);
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.72,
          minChildSize: 0.4,
          maxChildSize: 0.92,
          builder: (_, controller) {
            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.sm,
                    AppSpacing.xs,
                    AppSpacing.xs,
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.toc_rounded,
                        color: theme.colorScheme.primary,
                      ),
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(
                        child: Text(
                          'Document Index',
                          style: theme.textTheme.titleLarge,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Close',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.of(ctx).pop(),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: bundle.index.isEmpty
                      ? const EmptyStateView(
                          icon: Icons.list_alt_rounded,
                          title: 'No Index Entries',
                          subtitle:
                              'This document has no detected chapters, sections, or pages yet.',
                        )
                      : ListView.separated(
                          controller: controller,
                          padding: const EdgeInsets.all(AppSpacing.md),
                          itemCount: bundle.index.length,
                          separatorBuilder: (_, __) =>
                              const SizedBox(height: AppSpacing.xxs),
                          itemBuilder: (_, idx) {
                            final entry = bundle.index[idx];
                            final isCurrent = _activeAnchorId == entry.anchorId;
                            final indent = (entry.level - 1) * 14.0;
                            final icon = switch (entry.kind) {
                              'chapter' => Icons.bookmark_rounded,
                              'table' => Icons.table_chart_outlined,
                              'page' => Icons.description_outlined,
                              _ => Icons.subdirectory_arrow_right_rounded,
                            };

                            return InkWell(
                              borderRadius:
                                  BorderRadius.circular(AppSpacing.radiusSm),
                              onTap: () {
                                Navigator.of(ctx).pop();
                                _jumpToAnchor(
                                  entry.anchorId,
                                  bundle.blocks,
                                  bundle.document.title,
                                );
                              },
                              child: Container(
                                padding: EdgeInsets.fromLTRB(
                                  AppSpacing.sm + indent,
                                  AppSpacing.xs,
                                  AppSpacing.sm,
                                  AppSpacing.xs,
                                ),
                                decoration: BoxDecoration(
                                  color: isCurrent
                                      ? theme.colorScheme.primary
                                          .withValues(alpha: 0.1)
                                      : null,
                                  borderRadius: BorderRadius.circular(
                                      AppSpacing.radiusSm),
                                ),
                                child: Row(
                                  children: [
                                    Icon(
                                      icon,
                                      size: 17,
                                      color: isCurrent
                                          ? theme.colorScheme.primary
                                          : theme.textTheme.bodySmall?.color,
                                    ),
                                    const SizedBox(width: AppSpacing.xs),
                                    Expanded(
                                      child: Text(
                                        entry.title,
                                        style: entry.level == 1
                                            ? theme.textTheme.labelLarge
                                                ?.copyWith(
                                                color: isCurrent
                                                    ? theme.colorScheme.primary
                                                    : null,
                                              )
                                            : theme.textTheme.bodyMedium
                                                ?.copyWith(
                                                color: isCurrent
                                                    ? theme.colorScheme.primary
                                                    : null,
                                              ),
                                      ),
                                    ),
                                    const SizedBox(width: AppSpacing.xs),
                                    Text(
                                      'p. ${entry.pageStart}',
                                      style: theme.textTheme.labelMedium,
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                ),
              ],
            );
          },
        );
      },
    );
  }

  void _openDocumentDetailsSheet(DigitalDocumentContentBundle bundle) {
    final relatedAsync = ref.read(documentRelatedProvider(widget.documentId));
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) {
        final theme = Theme.of(ctx);
        final doc = bundle.document;

        return Consumer(
          builder: (_, modalRef, __) {
            final livePrefs = modalRef.watch(readerPreferencesProvider);
            final liveRelated =
                modalRef.watch(documentRelatedProvider(widget.documentId));
            return Padding(
              padding: const EdgeInsets.all(AppSpacing.md),
              child: ListView(
                shrinkWrap: true,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Reader Settings & Info',
                          style: theme.textTheme.titleLarge,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.of(ctx).pop(),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text('Text Size', style: theme.textTheme.labelLarge),
                            Text(
                              '${(livePrefs.fontScale * 100).round()}%',
                              style: theme.textTheme.bodySmall,
                            ),
                          ],
                        ),
                        Row(
                          children: [
                            IconButton(
                              tooltip: 'Decrease font size',
                              onPressed: () => modalRef
                                  .read(readerPreferencesProvider.notifier)
                                  .setFontScale(livePrefs.fontScale - 0.1),
                              icon: const Icon(Icons.text_decrease_rounded),
                            ),
                            Expanded(
                              child: Slider(
                                value: livePrefs.fontScale,
                                min: 0.85,
                                max: 1.5,
                                divisions: 13,
                                onChanged: (v) => modalRef
                                    .read(readerPreferencesProvider.notifier)
                                    .setFontScale(v),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Increase font size',
                              onPressed: () => modalRef
                                  .read(readerPreferencesProvider.notifier)
                                  .setFontScale(livePrefs.fontScale + 0.1),
                              icon: const Icon(Icons.text_increase_rounded),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(doc.title, style: theme.textTheme.titleMedium),
                        const SizedBox(height: AppSpacing.xs),
                        Wrap(
                          spacing: AppSpacing.xs,
                          runSpacing: AppSpacing.xs,
                          children: [
                            StatusBadge(
                              label: doc.language.toUpperCase(),
                              tone: BadgeTone.info,
                            ),
                            if (bundle.version != null)
                              StatusBadge(
                                label: 'v${bundle.version!.versionNumber}',
                                tone: BadgeTone.success,
                              ),
                            StatusBadge(
                              label: '${bundle.stats.pageCount} pages',
                              tone: BadgeTone.neutral,
                            ),
                            StatusBadge(
                              label: '${bundle.stats.wordCount} words',
                              tone: BadgeTone.neutral,
                            ),
                          ],
                        ),
                        if (doc.referenceNumber != null) ...[
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            'Reference: ${doc.referenceNumber}',
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                        if (doc.issuingAuthority != null) ...[
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            'Authority: ${doc.issuingAuthority}',
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                        if (bundle.version?.effectiveFrom != null) ...[
                          const SizedBox(height: AppSpacing.xxs),
                          Text(
                            'Effective from: ${bundle.version!.effectiveFrom}',
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                      ],
                    ),
                  ),
                  if (bundle.versions.length > 1) ...[
                    const SizedBox(height: AppSpacing.md),
                    Text('Versions', style: theme.textTheme.titleMedium),
                    const SizedBox(height: AppSpacing.xs),
                    Wrap(
                      spacing: AppSpacing.xs,
                      children: bundle.versions
                          .map(
                            (v) => ChoiceChip(
                              label: Text('v${v.versionNumber}'),
                              selected: bundle.version?.id == v.id,
                              onSelected: (_) {
                                Navigator.of(ctx).pop();
                                setState(() {
                                  _selectedVersionId = v.id;
                                  _didApplyInitialJump = false;
                                });
                              },
                            ),
                          )
                          .toList(growable: false),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    'Related Amendments & Special Orders',
                    style: theme.textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  (relatedAsync.hasValue ? relatedAsync : liveRelated).when(
                    loading: () => const Padding(
                      padding: EdgeInsets.all(AppSpacing.sm),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                    error: (_, __) => Text(
                      'Could not load related instruments.',
                      style: theme.textTheme.bodySmall,
                    ),
                    data: (items) {
                      if (items.isEmpty) {
                        return Text(
                          'No permitted amendments or special orders linked.',
                          style: theme.textTheme.bodySmall,
                        );
                      }
                      return Column(
                        children: items
                            .map(
                              (item) => Padding(
                                padding:
                                    const EdgeInsets.only(bottom: AppSpacing.xs),
                                child: AppCard(
                                  onTap: () {
                                    Navigator.of(ctx).pop();
                                    Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => DigitalReaderScreen(
                                          documentId:
                                              item.instrument.documentId,
                                          initialTitle: item.instrument.title,
                                        ),
                                      ),
                                    );
                                  },
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            StatusBadge(
                                              label: item.relationshipType
                                                  .replaceAll('_', ' '),
                                              tone: item.isApplicableOnDate
                                                  ? BadgeTone.success
                                                  : BadgeTone.warning,
                                            ),
                                            const SizedBox(
                                                height: AppSpacing.xxs),
                                            Text(
                                              item.instrument.title,
                                              style:
                                                  theme.textTheme.titleMedium,
                                            ),
                                          ],
                                        ),
                                      ),
                                      const Icon(
                                        Icons.arrow_forward_ios_rounded,
                                        size: 16,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            )
                            .toList(growable: false),
                      );
                    },
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final prefs = ref.watch(readerPreferencesProvider);
    final contentAsync = ref.watch(
      documentContentProvider(
        (documentId: widget.documentId, versionId: _selectedVersionId),
      ),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(
          contentAsync.valueOrNull?.document.title ??
              widget.initialTitle ??
              'Document Reader',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        actions: [
          IconButton(
            key: const Key('reader_search_toggle'),
            tooltip: 'Search inside document',
            icon: Icon(
              _showSearchBar ? Icons.search_off_rounded : Icons.search_rounded,
            ),
            onPressed: () {
              setState(() {
                _showSearchBar = !_showSearchBar;
                if (!_showSearchBar) {
                  _searchController.clear();
                  _searchQuery = '';
                  _activeMatchCursor = 0;
                }
              });
            },
          ),
          if (contentAsync.hasValue)
            IconButton(
              key: const Key('reader_index_button'),
              tooltip: 'Document Index',
              icon: const Icon(Icons.toc_rounded),
              onPressed: () =>
                  _openTableOfContents(contentAsync.requireValue),
            ),
          if (contentAsync.hasValue)
            IconButton(
              key: const Key('reader_info_button'),
              tooltip: 'Reader settings & details',
              icon: const Icon(Icons.tune_rounded),
              onPressed: () =>
                  _openDocumentDetailsSheet(contentAsync.requireValue),
            ),
        ],
      ),
      body: contentAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) {
          final apiErr = err is ApiException ? err : null;
          final revoked = apiErr?.isForbidden == true;
          return ErrorStateView(
            icon: revoked
                ? Icons.lock_outline_rounded
                : Icons.menu_book_outlined,
            title: revoked ? 'Access Denied' : 'Unable to Open Document',
            message: revoked
                ? 'You are no longer authorized to view this document.'
                : (apiErr?.message ?? err.toString()),
            onRetry: revoked
                ? null
                : () => ref.invalidate(
                      documentContentProvider((
                        documentId: widget.documentId,
                        versionId: _selectedVersionId,
                      )),
                    ),
          );
        },
        data: (bundle) {
          if (!_didApplyInitialJump && bundle.blocks.isNotEmpty) {
            _didApplyInitialJump = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (!mounted) return;
              if (widget.initialAnchorId != null) {
                _jumpToAnchor(
                  widget.initialAnchorId!,
                  bundle.blocks,
                  bundle.document.title,
                );
              } else {
                ref
                    .read(readerPreferencesProvider.notifier)
                    .recordReadingProgress(
                      documentId: widget.documentId,
                      documentTitle: bundle.document.title,
                      anchorId: bundle.blocks.first.anchorId,
                    );
              }
            });
          }

          if (bundle.blocks.isEmpty) {
            return const EmptyStateView(
              icon: Icons.text_snippet_outlined,
              title: 'Digital Text Unavailable',
              subtitle:
                  'This document has not finished text conversion yet. Ask an administrator to reprocess it.',
            );
          }

          final matches = _matchedBlocks(bundle.blocks);
          final activeMatchAnchor = matches.isNotEmpty &&
                  _activeMatchCursor < matches.length
              ? matches[_activeMatchCursor].anchorId
              : null;

          String? lastRenderedChapter;
          String? lastRenderedSection;

          return Column(
            children: [
              if (_showSearchBar)
                Container(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.xs,
                    AppSpacing.xs,
                    AppSpacing.xs,
                  ),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.surface,
                    border: Border(
                      bottom: BorderSide(color: theme.dividerColor),
                    ),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          key: const Key('in_doc_search_field'),
                          controller: _searchController,
                          autofocus: widget.initialSearchQuery == null,
                          decoration: const InputDecoration(
                            hintText: 'Find in this document...',
                            prefixIcon: Icon(Icons.search_rounded, size: 20),
                            isDense: true,
                          ),
                          onChanged: (val) {
                            setState(() {
                              _searchQuery = val;
                              _activeMatchCursor = 0;
                            });
                            final nextMatches = _matchedBlocks(bundle.blocks);
                            if (nextMatches.isNotEmpty) {
                              _jumpToAnchor(
                                nextMatches.first.anchorId,
                                bundle.blocks,
                                bundle.document.title,
                              );
                            }
                          },
                        ),
                      ),
                      const SizedBox(width: AppSpacing.xs),
                      if (_searchQuery.trim().isNotEmpty)
                        Text(
                          matches.isEmpty
                              ? '0'
                              : '${_activeMatchCursor + 1}/${matches.length}',
                          style: theme.textTheme.labelMedium,
                        ),
                      IconButton(
                        tooltip: 'Previous match',
                        onPressed: matches.isEmpty
                            ? null
                            : () => _stepMatch(
                                  -1,
                                  bundle.blocks,
                                  bundle.document.title,
                                ),
                        icon: const Icon(Icons.keyboard_arrow_up_rounded),
                      ),
                      IconButton(
                        tooltip: 'Next match',
                        onPressed: matches.isEmpty
                            ? null
                            : () => _stepMatch(
                                  1,
                                  bundle.blocks,
                                  bundle.document.title,
                                ),
                        icon: const Icon(Icons.keyboard_arrow_down_rounded),
                      ),
                    ],
                  ),
                ),
              // Quick reading index bar
              Material(
                color: theme.colorScheme.surfaceContainerHighest
                    .withValues(alpha: 0.45),
                child: InkWell(
                  onTap: () => _openTableOfContents(bundle),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.md,
                      vertical: AppSpacing.xs,
                    ),
                    child: Row(
                      children: [
                        Icon(
                          Icons.menu_book_outlined,
                          size: 16,
                          color: theme.colorScheme.primary,
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: Text(
                            _currentContextLabel(bundle),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.labelMedium?.copyWith(
                              color: theme.textTheme.bodyMedium?.color,
                            ),
                          ),
                        ),
                        Text(
                          '${bundle.index.length} index items',
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: theme.colorScheme.primary,
                          ),
                        ),
                        const SizedBox(width: 4),
                        Icon(
                          Icons.expand_more_rounded,
                          size: 18,
                          color: theme.colorScheme.primary,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  controller: _scrollController,
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.md,
                    AppSpacing.md,
                    AppSpacing.md,
                    AppSpacing.xxl,
                  ),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 720),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          _DocumentTitleHeader(bundle: bundle),
                          const SizedBox(height: AppSpacing.lg),
                          for (final block in bundle.blocks) ...[
                            Builder(
                              builder: (context) {
                                final showChapter = block.chapterRef != null &&
                                    block.chapterRef != lastRenderedChapter;
                                if (showChapter) {
                                  lastRenderedChapter = block.chapterRef;
                                  lastRenderedSection = null;
                                }
                                final showSection = block.type == 'prose' &&
                                    block.sectionRef != null &&
                                    block.sectionRef != lastRenderedSection;
                                if (showSection) {
                                  lastRenderedSection = block.sectionRef;
                                }

                                final isActiveMatch =
                                    activeMatchAnchor == block.anchorId ||
                                        _activeAnchorId == block.anchorId;

                                return Container(
                                  key: _keyForAnchor(block.anchorId),
                                  margin: const EdgeInsets.only(
                                      bottom: AppSpacing.md),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.stretch,
                                    children: [
                                      if (showChapter) ...[
                                        Container(
                                          margin: const EdgeInsets.only(
                                              top: AppSpacing.sm,
                                              bottom: AppSpacing.sm),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: AppSpacing.sm,
                                            vertical: AppSpacing.xs,
                                          ),
                                          decoration: BoxDecoration(
                                            color: theme.colorScheme.primary
                                                .withValues(alpha: 0.08),
                                            borderRadius: BorderRadius.circular(
                                                AppSpacing.radiusSm),
                                            border: Border(
                                              left: BorderSide(
                                                color:
                                                    theme.colorScheme.primary,
                                                width: 3.5,
                                              ),
                                            ),
                                          ),
                                          child: HighlightedText(
                                            text: block.chapterRef!,
                                            query: _searchQuery,
                                            style: theme.textTheme.titleMedium
                                                ?.copyWith(
                                              color: theme.colorScheme.primary,
                                              fontSize: 16 * prefs.fontScale,
                                            ),
                                          ),
                                        ),
                                      ],
                                      if (showSection) ...[
                                        Padding(
                                          padding: const EdgeInsets.only(
                                              top: AppSpacing.xs,
                                              bottom: AppSpacing.xxs),
                                          child: Row(
                                            children: [
                                              Expanded(
                                                child: HighlightedText(
                                                  text: block.sectionRef!,
                                                  query: _searchQuery,
                                                  style: theme
                                                      .textTheme.titleMedium
                                                      ?.copyWith(
                                                    fontSize:
                                                        15.5 * prefs.fontScale,
                                                  ),
                                                ),
                                              ),
                                              StatusBadge(
                                                label: 'p. ${block.pageStart}',
                                                tone: BadgeTone.neutral,
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                      if (block.type == 'table' &&
                                          block.table != null)
                                        DigitalTableCard(
                                          table: block.table!,
                                          fontScale: prefs.fontScale,
                                          searchQuery: _searchQuery,
                                          isActiveMatch: isActiveMatch,
                                        )
                                      else
                                        _ProseBlockCard(
                                          block: block,
                                          fontScale: prefs.fontScale,
                                          searchQuery: _searchQuery,
                                          isHighlighted: isActiveMatch,
                                          onCopy: () => _copySection(
                                            bundle.document.title,
                                            block,
                                          ),
                                          onShare: () => _shareSection(
                                            bundle.document.title,
                                            block,
                                          ),
                                        ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  String _currentContextLabel(DigitalDocumentContentBundle bundle) {
    final anchor = _activeAnchorId;
    if (anchor != null) {
      final hit = bundle.blocks.where((b) => b.anchorId == anchor).firstOrNull;
      if (hit != null) {
        final parts = <String>[
          if (hit.chapterRef != null) hit.chapterRef!,
          if (hit.sectionRef != null) hit.sectionRef!,
          'p. ${hit.pageStart}',
        ];
        return parts.join(' • ');
      }
    }
    return bundle.version != null
        ? 'v${bundle.version!.versionNumber} • ${bundle.stats.pageCount} pages'
        : 'Open Document Index';
  }

  void _copySection(String docTitle, DigitalBlock block) {
    final citation = [
      docTitle,
      if (block.sectionRef != null) block.sectionRef!,
      'p. ${block.pageStart}',
    ].join(' — ');
    Clipboard.setData(ClipboardData(text: '$citation\n\n${block.content}'));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Section copied with citation'),
        duration: Duration(seconds: 2),
      ),
    );
  }

  void _shareSection(String docTitle, DigitalBlock block) {
    final citation = [
      docTitle,
      if (block.sectionRef != null) block.sectionRef!,
      'p. ${block.pageStart}',
    ].join(' — ');
    Share.share('$citation\n\n${block.content}');
  }
}

class _DocumentTitleHeader extends StatelessWidget {
  const _DocumentTitleHeader({required this.bundle});

  final DigitalDocumentContentBundle bundle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final doc = bundle.document;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: AppSpacing.xs,
            runSpacing: AppSpacing.xs,
            children: [
              StatusBadge(
                label: doc.language.toUpperCase(),
                tone: BadgeTone.info,
                icon: Icons.translate_rounded,
              ),
              if (bundle.version != null)
                StatusBadge(
                  label: 'v${bundle.version!.versionNumber}',
                  tone: BadgeTone.success,
                ),
              StatusBadge(
                label: '${bundle.stats.pageCount} pages',
                tone: BadgeTone.neutral,
              ),
              if (bundle.stats.tableCount > 0)
                StatusBadge(
                  label: '${bundle.stats.tableCount} tables',
                  tone: BadgeTone.neutral,
                  icon: Icons.table_chart_outlined,
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          Text(doc.title, style: theme.textTheme.headlineMedium),
          if (doc.referenceNumber != null || doc.issuingAuthority != null) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              [
                if (doc.referenceNumber != null) doc.referenceNumber!,
                if (doc.issuingAuthority != null) doc.issuingAuthority!,
              ].join(' • '),
              style: theme.textTheme.bodySmall,
            ),
          ],
        ],
      ),
    );
  }
}

class _ProseBlockCard extends StatelessWidget {
  const _ProseBlockCard({
    required this.block,
    required this.fontScale,
    required this.searchQuery,
    required this.isHighlighted,
    required this.onCopy,
    required this.onShare,
  });

  final DigitalBlock block;
  final double fontScale;
  final String searchQuery;
  final bool isHighlighted;
  final VoidCallback onCopy;
  final VoidCallback onShare;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: BorderRadius.circular(AppSpacing.radiusMd),
        border: Border.all(
          color: isHighlighted
              ? theme.colorScheme.primary
              : theme.dividerColor.withValues(alpha: 0.55),
          width: isHighlighted ? 1.5 : 0.8,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          HighlightedText(
            text: block.content,
            query: searchQuery,
            isActiveBlock: isHighlighted,
            style: theme.textTheme.bodyLarge?.copyWith(
              fontSize: 16 * fontScale,
              height: 1.65,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Row(
            children: [
              Text(
                block.pageStart == block.pageEnd
                    ? 'Page ${block.pageStart}'
                    : 'Pages ${block.pageStart}–${block.pageEnd}',
                style: theme.textTheme.labelMedium,
              ),
              const Spacer(),
              IconButton(
                tooltip: 'Copy section',
                visualDensity: VisualDensity.compact,
                iconSize: 18,
                onPressed: onCopy,
                icon: const Icon(Icons.copy_rounded),
              ),
              IconButton(
                tooltip: 'Share section',
                visualDensity: VisualDensity.compact,
                iconSize: 18,
                onPressed: onShare,
                icon: const Icon(Icons.share_outlined),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

