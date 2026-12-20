import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/empty_state_view.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../domain/models/document.dart';
import '../documents/document_detail_screen.dart';
import '../documents/document_providers.dart';

/// Document Library screen (Screen 7 of Section 8.1) with search & category filter.
class DocumentLibraryScreen extends ConsumerStatefulWidget {
  const DocumentLibraryScreen({super.key});

  @override
  ConsumerState<DocumentLibraryScreen> createState() =>
      _DocumentLibraryScreenState();
}

class _DocumentLibraryScreenState extends ConsumerState<DocumentLibraryScreen> {
  final _searchController = TextEditingController();
  String _searchQuery = '';
  String? _selectedCategoryId;
  String? _selectedLanguage;

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  List<DocumentModel> _filterDocuments(List<DocumentModel> docs) {
    final q = _searchQuery.trim().toLowerCase();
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

    return Scaffold(
      appBar: AppBar(
        title: const Text('Document Library'),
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
              key: const Key('library_search_field'),
              controller: _searchController,
              onChanged: (value) => setState(() => _searchQuery = value),
              decoration: InputDecoration(
                hintText: 'Search permitted documents or references',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _searchQuery.isNotEmpty
                    ? IconButton(
                        tooltip: 'Clear search',
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () {
                          _searchController.clear();
                          setState(() => _searchQuery = '');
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
                _FilterPill(
                  label: 'All Categories',
                  selected: _selectedCategoryId == null,
                  onSelected: () => setState(() => _selectedCategoryId = null),
                ),
                ...categoriesAsync.maybeWhen(
                  data: (cats) => cats.map(
                    (cat) => Padding(
                      padding: const EdgeInsets.only(left: AppSpacing.xs),
                      child: _FilterPill(
                        label: cat.name,
                        selected: _selectedCategoryId == cat.id,
                        onSelected: () => setState(
                          () => _selectedCategoryId =
                              _selectedCategoryId == cat.id ? null : cat.id,
                        ),
                      ),
                    ),
                  ),
                  orElse: () => const <Widget>[],
                ),
                const SizedBox(width: AppSpacing.xs),
                _FilterPill(
                  label: 'English',
                  selected: _selectedLanguage == 'en',
                  onSelected: () => setState(
                    () => _selectedLanguage =
                        _selectedLanguage == 'en' ? null : 'en',
                  ),
                ),
                const SizedBox(width: AppSpacing.xs),
                _FilterPill(
                  label: 'Malayalam',
                  selected: _selectedLanguage == 'ml',
                  onSelected: () => setState(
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
                  title: 'Failed to Load Library',
                  message: apiErr?.message ?? err.toString(),
                  onRetry: () => ref.invalidate(authorizedDocumentsProvider),
                );
              },
              data: (docs) {
                final filtered = _filterDocuments(docs);
                if (filtered.isEmpty) {
                  return EmptyStateView(
                    icon: Icons.folder_open_rounded,
                    title: docs.isEmpty
                        ? 'No Documents Assigned'
                        : 'No Matching Documents',
                    subtitle: docs.isEmpty
                        ? 'Your administrator has not assigned any documents to your account yet.'
                        : 'Try clearing your search or category filter.',
                  );
                }

                return RefreshIndicator(
                  onRefresh: () async {
                    ref.invalidate(authorizedDocumentsProvider);
                    ref.invalidate(documentCategoriesProvider);
                  },
                  child: ListView.separated(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    itemCount: filtered.length,
                    separatorBuilder: (_, __) =>
                        const SizedBox(height: AppSpacing.sm),
                    itemBuilder: (context, index) {
                      final doc = filtered[index];
                      return AppCard(
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => DocumentDetailScreen(
                                documentId: doc.id,
                                initialTitle: doc.title,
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
                                  label: doc.language.toUpperCase(),
                                  tone: BadgeTone.info,
                                  icon: Icons.translate_rounded,
                                ),
                                const SizedBox(width: AppSpacing.xs),
                                if (doc.isPlatformWide)
                                  const StatusBadge(
                                    label: 'Platform-wide',
                                    tone: BadgeTone.neutral,
                                    icon: Icons.public_rounded,
                                  ),
                                const Spacer(),
                                Icon(
                                  Icons.chevron_right_rounded,
                                  color: theme.colorScheme.onSurface
                                      .withValues(alpha: 0.45),
                                ),
                              ],
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              doc.title,
                              style: theme.textTheme.titleMedium,
                            ),
                            if (doc.referenceNumber != null ||
                                doc.issuingAuthority != null)
                              Padding(
                                padding:
                                    const EdgeInsets.only(top: AppSpacing.xxs),
                                child: Text(
                                  [
                                    if (doc.referenceNumber != null)
                                      doc.referenceNumber!,
                                    if (doc.issuingAuthority != null)
                                      doc.issuingAuthority!,
                                  ].join(' · '),
                                  style: theme.textTheme.bodySmall,
                                ),
                              ),
                          ],
                        ),
                      );
                    },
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

class _FilterPill extends StatelessWidget {
  const _FilterPill({
    required this.label,
    required this.selected,
    required this.onSelected,
  });

  final String label;
  final bool selected;
  final VoidCallback onSelected;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return FilterChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onSelected(),
      showCheckmark: false,
      selectedColor: theme.colorScheme.primary.withValues(alpha: 0.14),
      labelStyle: theme.textTheme.labelMedium?.copyWith(
        color: selected
            ? theme.colorScheme.primary
            : theme.textTheme.bodyMedium?.color,
        fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
      ),
      side: BorderSide(
        color: selected ? theme.colorScheme.primary : theme.dividerColor,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppSpacing.radiusPill),
      ),
    );
  }
}
