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
import '../settings/reader_preferences_controller.dart';

/// Primary Documents Tab: displays each permitted document separately as a digital book.
class DocumentsHomeScreen extends ConsumerStatefulWidget {
  const DocumentsHomeScreen({
    super.key,
    required this.onOpenIndex,
    required this.onOpenSearch,
  });

  final VoidCallback onOpenIndex;
  final VoidCallback onOpenSearch;

  @override
  ConsumerState<DocumentsHomeScreen> createState() =>
      _DocumentsHomeScreenState();
}

class _DocumentsHomeScreenState extends ConsumerState<DocumentsHomeScreen> {
  final _filterController = TextEditingController();
  String _filterQuery = '';
  String? _selectedCategoryId;
  String? _selectedLanguage;

  @override
  void dispose() {
    _filterController.dispose();
    super.dispose();
  }

  List<DocumentModel> _filterDocs(List<DocumentModel> docs) {
    final q = _filterQuery.trim().toLowerCase();
    return docs.where((doc) {
      if (_selectedCategoryId != null &&
          doc.categoryId != _selectedCategoryId) {
        return false;
      }
      if (_selectedLanguage != null && doc.language != _selectedLanguage) {
        return false;
      }
      if (q.isEmpty) return true;
      return doc.title.toLowerCase().contains(q) ||
          (doc.referenceNumber?.toLowerCase().contains(q) ?? false) ||
          (doc.issuingAuthority?.toLowerCase().contains(q) ?? false);
    }).toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final docsAsync = ref.watch(authorizedDocumentsProvider);
    final categoriesAsync = ref.watch(documentCategoriesProvider);
    final prefs = ref.watch(readerPreferencesProvider);

    final categoryMap = <String, String>{
      for (final c in categoriesAsync.valueOrNull ?? const <DocumentCategory>[])
        c.id: c.name,
    };

    return Scaffold(
      appBar: AppBar(
        title: const Text('Digital Documents'),
        actions: [
          IconButton(
            tooltip: 'Open App Index',
            icon: const Icon(Icons.format_list_bulleted_rounded),
            onPressed: widget.onOpenIndex,
          ),
          IconButton(
            tooltip: 'Global Search',
            icon: const Icon(Icons.search_rounded),
            onPressed: widget.onOpenSearch,
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.md,
              AppSpacing.xs,
              AppSpacing.md,
              AppSpacing.xs,
            ),
            child: TextField(
              key: const Key('documents_filter_field'),
              controller: _filterController,
              onChanged: (v) => setState(() => _filterQuery = v),
              decoration: InputDecoration(
                hintText: 'Filter documents by title or reference...',
                prefixIcon: const Icon(Icons.filter_list_rounded),
                suffixIcon: _filterQuery.isNotEmpty
                    ? IconButton(
                        tooltip: 'Clear filter',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () {
                          _filterController.clear();
                          setState(() => _filterQuery = '');
                        },
                      )
                    : null,
              ),
            ),
          ),
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              children: [
                _FilterChipPill(
                  label: 'All',
                  selected: _selectedCategoryId == null,
                  onTap: () => setState(() => _selectedCategoryId = null),
                ),
                ...categoriesAsync.maybeWhen(
                  data: (cats) => cats.map(
                    (c) => Padding(
                      padding: const EdgeInsets.only(left: AppSpacing.xs),
                      child: _FilterChipPill(
                        label: c.name,
                        selected: _selectedCategoryId == c.id,
                        onTap: () => setState(
                          () => _selectedCategoryId =
                              _selectedCategoryId == c.id ? null : c.id,
                        ),
                      ),
                    ),
                  ),
                  orElse: () => const <Widget>[],
                ),
                const SizedBox(width: AppSpacing.xs),
                _FilterChipPill(
                  label: 'English',
                  selected: _selectedLanguage == 'en',
                  onTap: () => setState(
                    () => _selectedLanguage =
                        _selectedLanguage == 'en' ? null : 'en',
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                _FilterChipPill(
                  label: 'Malayalam',
                  selected: _selectedLanguage == 'ml',
                  onTap: () => setState(
                    () => _selectedLanguage =
                        _selectedLanguage == 'ml' ? null : 'ml',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Expanded(
            child: docsAsync.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (err, _) {
                final apiErr = err is ApiException ? err : null;
                return ErrorStateView(
                  title: 'Failed to Load Documents',
                  message: apiErr?.message ?? err.toString(),
                  onRetry: () => ref.invalidate(authorizedDocumentsProvider),
                );
              },
              data: (docs) {
                final filtered = _filterDocs(docs);
                if (filtered.isEmpty) {
                  return EmptyStateView(
                    icon: Icons.auto_stories_outlined,
                    title: docs.isEmpty
                        ? 'No Documents Assigned'
                        : 'No Matching Documents',
                    subtitle: docs.isEmpty
                        ? 'Ask your administrator to grant access to documents for your account.'
                        : 'Try clearing your filter or search terms.',
                  );
                }

                final showResume = _filterQuery.isEmpty &&
                    _selectedCategoryId == null &&
                    prefs.lastReadDocId != null &&
                    docs.any((d) => d.id == prefs.lastReadDocId);

                return RefreshIndicator(
                  onRefresh: () async {
                    ref.invalidate(authorizedDocumentsProvider);
                    ref.invalidate(documentCategoriesProvider);
                  },
                  child: ListView(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    children: [
                      if (showResume) ...[
                        AppCard(
                          backgroundColor: theme.colorScheme.primary
                              .withValues(alpha: 0.08),
                          borderColor: theme.colorScheme.primary
                              .withValues(alpha: 0.35),
                          onTap: () {
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => DigitalReaderScreen(
                                  documentId: prefs.lastReadDocId!,
                                  initialTitle: prefs.lastReadDocTitle,
                                  initialAnchorId: prefs.lastReadAnchorId,
                                ),
                              ),
                            );
                          },
                          child: Row(
                            children: [
                              Icon(
                                Icons.bookmark_added_rounded,
                                color: theme.colorScheme.primary,
                              ),
                              const SizedBox(width: AppSpacing.sm),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Continue Reading',
                                      style:
                                          theme.textTheme.labelMedium?.copyWith(
                                        color: theme.colorScheme.primary,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    Text(
                                      prefs.lastReadDocTitle ?? '',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: theme.textTheme.titleMedium,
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
                        const SizedBox(height: AppSpacing.md),
                      ],
                      for (int i = 0; i < filtered.length; i++) ...[
                        _DocumentBookCard(
                          doc: filtered[i],
                          categoryName: filtered[i].categoryId != null
                              ? categoryMap[filtered[i].categoryId!]
                              : null,
                          onTap: () {
                            Navigator.of(context).push(
                              MaterialPageRoute<void>(
                                builder: (_) => DigitalReaderScreen(
                                  documentId: filtered[i].id,
                                  initialTitle: filtered[i].title,
                                ),
                              ),
                            );
                          },
                        ),
                        if (i < filtered.length - 1)
                          const SizedBox(height: AppSpacing.sm),
                      ],
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _DocumentBookCard extends StatelessWidget {
  const _DocumentBookCard({
    required this.doc,
    this.categoryName,
    required this.onTap,
  });

  final DocumentModel doc;
  final String? categoryName;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppCard(
      onTap: onTap,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 44,
            height: 54,
            decoration: BoxDecoration(
              color: theme.colorScheme.primary.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(AppSpacing.radiusSm),
            ),
            child: Icon(
              Icons.menu_book_rounded,
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: AppSpacing.xs,
                  runSpacing: AppSpacing.xxs,
                  children: [
                    if (categoryName != null)
                      StatusBadge(
                        label: categoryName!,
                        tone: BadgeTone.neutral,
                      ),
                    StatusBadge(
                      label: doc.language.toUpperCase(),
                      tone: BadgeTone.info,
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xs),
                Text(
                  doc.title,
                  style: theme.textTheme.titleMedium,
                ),
                if (doc.referenceNumber != null ||
                    doc.issuingAuthority != null) ...[
                  const SizedBox(height: AppSpacing.xxs),
                  Text(
                    [
                      if (doc.referenceNumber != null) doc.referenceNumber!,
                      if (doc.issuingAuthority != null) doc.issuingAuthority!,
                    ].join(' • '),
                    style: theme.textTheme.bodySmall,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
          const Icon(Icons.chevron_right_rounded),
        ],
      ),
    );
  }
}

class _FilterChipPill extends StatelessWidget {
  const _FilterChipPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
    );
  }
}

