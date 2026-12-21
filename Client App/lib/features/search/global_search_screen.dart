import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/highlighted_text.dart';
import '../../core/widgets/status_badge.dart';
import '../../domain/models/document.dart';
import '../auth/auth_controller.dart';
import '../documents/document_providers.dart';
import '../reader/digital_reader_screen.dart';
import '../settings/reader_preferences_controller.dart';

/// Global Full-Text Search tab across all converted digital documents.
class GlobalSearchScreen extends ConsumerStatefulWidget {
  const GlobalSearchScreen({super.key});

  @override
  ConsumerState<GlobalSearchScreen> createState() => _GlobalSearchScreenState();
}

class _GlobalSearchScreenState extends ConsumerState<GlobalSearchScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;
  String _submittedQuery = '';
  String? _selectedCategoryId;
  String? _selectedLanguage;
  bool _isSearching = false;
  String? _error;
  List<DocumentSearchHit> _hits = const [];

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _executeSearch(String query, {bool saveRecent = false}) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) {
      setState(() {
        _submittedQuery = '';
        _hits = const [];
        _error = null;
        _isSearching = false;
      });
      return;
    }

    setState(() {
      _submittedQuery = trimmed;
      _isSearching = true;
      _error = null;
    });

    if (saveRecent) {
      ref.read(readerPreferencesProvider.notifier).addRecentSearch(trimmed);
    }

    try {
      final results = await ref.read(readerRepositoryProvider).searchDocuments(
            trimmed,
            categoryId: _selectedCategoryId,
            language: _selectedLanguage,
          );
      if (!mounted) return;
      setState(() {
        _hits = results;
        _isSearching = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _isSearching = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _isSearching = false;
      });
    }
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    if (value.trim().isEmpty) {
      setState(() {
        _submittedQuery = '';
        _hits = const [];
        _error = null;
        _isSearching = false;
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 350), () {
      _executeSearch(value);
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final categoriesAsync = ref.watch(documentCategoriesProvider);
    final recentSearches = ref.watch(readerPreferencesProvider).recentSearches;

    return Scaffold(
      appBar: AppBar(title: const Text('Search Documents')),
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
              key: const Key('global_search_field'),
              controller: _searchController,
              textInputAction: TextInputAction.search,
              onChanged: _onQueryChanged,
              onSubmitted: (val) => _executeSearch(val, saveRecent: true),
              decoration: InputDecoration(
                hintText: 'Search rules, tables, clauses, or Malayalam text...',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _searchController.text.isNotEmpty
                    ? IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () {
                          _searchController.clear();
                          _executeSearch('');
                        },
                      )
                    : null,
              ),
            ),
          ),
          SizedBox(
            height: 42,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              children: [
                ChoiceChip(
                  label: const Text('All Categories'),
                  selected: _selectedCategoryId == null,
                  onSelected: (_) {
                    setState(() => _selectedCategoryId = null);
                    if (_submittedQuery.isNotEmpty) {
                      _executeSearch(_submittedQuery);
                    }
                  },
                ),
                ...categoriesAsync.maybeWhen(
                  data: (cats) => cats.map(
                    (c) => Padding(
                      padding: const EdgeInsets.only(left: AppSpacing.xs),
                      child: ChoiceChip(
                        label: Text(c.name),
                        selected: _selectedCategoryId == c.id,
                        onSelected: (_) {
                          setState(
                            () => _selectedCategoryId =
                                _selectedCategoryId == c.id ? null : c.id,
                          );
                          if (_submittedQuery.isNotEmpty) {
                            _executeSearch(_submittedQuery);
                          }
                        },
                      ),
                    ),
                  ),
                  orElse: () => const <Widget>[],
                ),
                const SizedBox(width: AppSpacing.xs),
                ChoiceChip(
                  label: const Text('EN'),
                  selected: _selectedLanguage == 'en',
                  onSelected: (_) {
                    setState(
                      () => _selectedLanguage =
                          _selectedLanguage == 'en' ? null : 'en',
                    );
                    if (_submittedQuery.isNotEmpty) {
                      _executeSearch(_submittedQuery);
                    }
                  },
                ),
                const SizedBox(width: AppSpacing.xs),
                ChoiceChip(
                  label: const Text('ML'),
                  selected: _selectedLanguage == 'ml',
                  onSelected: (_) {
                    setState(
                      () => _selectedLanguage =
                          _selectedLanguage == 'ml' ? null : 'ml',
                    );
                    if (_submittedQuery.isNotEmpty) {
                      _executeSearch(_submittedQuery);
                    }
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Expanded(
            child: _buildBody(context, theme, recentSearches),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    ThemeData theme,
    List<String> recentSearches,
  ) {
    if (_submittedQuery.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          if (recentSearches.isNotEmpty) ...[
            Text('Recent Searches', style: theme.textTheme.titleMedium),
            const SizedBox(height: AppSpacing.xs),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: recentSearches
                  .map(
                    (term) => ActionChip(
                      avatar: const Icon(Icons.history_rounded, size: 16),
                      label: Text(term),
                      onPressed: () {
                        _searchController.text = term;
                        _executeSearch(term, saveRecent: true);
                      },
                    ),
                  )
                  .toList(growable: false),
            ),
            const SizedBox(height: AppSpacing.lg),
          ],
          const EmptyStateView(
            icon: Icons.manage_search_rounded,
            title: 'Search Converted Text',
            subtitle:
                'Search across all permitted digital documents, sections, tables, and Malayalam clauses.',
          ),
        ],
      );
    }

    if (_isSearching) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return ErrorStateView(
        title: 'Search Failed',
        message: _error!,
        onRetry: () => _executeSearch(_submittedQuery),
      );
    }

    if (_hits.isEmpty) {
      return EmptyStateView(
        icon: Icons.search_off_rounded,
        title: 'No Matches Found',
        subtitle: 'No permitted document text matched "$_submittedQuery".',
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.md),
      itemCount: _hits.length,
      separatorBuilder: (_, __) => const SizedBox(height: AppSpacing.sm),
      itemBuilder: (context, idx) {
        final hit = _hits[idx];
        final locationParts = <String>[
          if (hit.chapterRef != null) hit.chapterRef!,
          if (hit.sectionRef != null) hit.sectionRef!,
          if (hit.pageNumber != null) 'p. ${hit.pageNumber}',
        ];

        return AppCard(
          onTap: () {
            ref
                .read(readerPreferencesProvider.notifier)
                .addRecentSearch(_submittedQuery);
            Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => DigitalReaderScreen(
                  documentId: hit.documentId,
                  initialTitle: hit.documentTitle,
                  initialVersionId: hit.versionId,
                  initialAnchorId: hit.anchorId,
                  initialSearchQuery: _submittedQuery,
                ),
              ),
            );
          },
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  StatusBadge(
                    label: hit.matchKind == 'table'
                        ? 'Table'
                        : hit.matchKind == 'metadata'
                            ? 'Document'
                            : 'Text',
                    tone: hit.matchKind == 'table'
                        ? BadgeTone.info
                        : BadgeTone.neutral,
                    icon: hit.matchKind == 'table'
                        ? Icons.table_chart_outlined
                        : Icons.article_outlined,
                  ),
                  const SizedBox(width: AppSpacing.xs),
                  StatusBadge(
                    label: hit.language.toUpperCase(),
                    tone: BadgeTone.info,
                  ),
                  if (hit.pageNumber != null) ...[
                    const Spacer(),
                    Text(
                      'p. ${hit.pageNumber}',
                      style: theme.textTheme.labelMedium,
                    ),
                  ],
                ],
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(hit.documentTitle, style: theme.textTheme.titleMedium),
              if (locationParts.isNotEmpty) ...[
                const SizedBox(height: 2),
                Text(
                  locationParts.join(' • '),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.primary,
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.xs),
              HighlightedText(
                text: hit.snippet,
                query: _submittedQuery,
                selectable: false,
                maxLines: 4,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodyMedium,
              ),
            ],
          ),
        );
      },
    );
  }
}

