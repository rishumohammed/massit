import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/status_badge.dart';
import '../../domain/models/document.dart';
import 'document_providers.dart';
import 'pdf_viewer_screen.dart';

/// Document Details screen (Screen 8 of Section 8.1) displaying metadata,
/// versions, regulatory instruments, related amendments/special orders, and PDF trigger.
class DocumentDetailScreen extends ConsumerWidget {
  const DocumentDetailScreen({
    super.key,
    required this.documentId,
    this.initialTitle,
  });

  final String documentId;
  final String? initialTitle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final detailsAsync = ref.watch(documentDetailsProvider(documentId));
    final relatedAsync = ref.watch(documentRelatedProvider(documentId));

    return Scaffold(
      appBar: AppBar(
        title: Text(initialTitle ?? 'Document Details'),
      ),
      body: detailsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) {
          final apiErr = err is ApiException ? err : null;
          final revoked = apiErr?.isForbidden == true;
          return ErrorStateView(
            icon: revoked
                ? Icons.lock_outline_rounded
                : Icons.description_outlined,
            title: revoked
                ? 'Access Denied'
                : 'Unable to Load Document',
            message: revoked
                ? 'You are no longer authorized to view this document.'
                : (apiErr?.message ?? err.toString()),
            onRetry: revoked
                ? null
                : () => ref.invalidate(documentDetailsProvider(documentId)),
          );
        },
        data: (bundle) {
          final doc = bundle.document;
          return RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(documentDetailsProvider(documentId));
              ref.invalidate(documentRelatedProvider(documentId));
            },
            child: ListView(
              padding: const EdgeInsets.all(AppSpacing.md),
              children: [
                AppCard(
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
                          StatusBadge(
                            label: doc.status,
                            tone: doc.status == 'published'
                                ? BadgeTone.success
                                : BadgeTone.neutral,
                            icon: doc.status == 'published'
                                ? Icons.check_circle_outline_rounded
                                : Icons.info_outline_rounded,
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(doc.title, style: theme.textTheme.headlineMedium),
                      if (doc.referenceNumber != null) ...[
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          'Ref: ${doc.referenceNumber}',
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
                      const SizedBox(height: AppSpacing.md),
                      ElevatedButton.icon(
                        key: const Key('open_pdf_button'),
                        onPressed: () {
                          Navigator.of(context).push(
                            MaterialPageRoute<void>(
                              builder: (_) => PdfViewerScreen(
                                documentId: doc.id,
                                documentTitle: doc.title,
                              ),
                            ),
                          );
                        },
                        icon: const Icon(Icons.picture_as_pdf_rounded, size: 18),
                        label: const Text('Open PDF Viewer'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                Text('Versions', style: theme.textTheme.titleMedium),
                const SizedBox(height: AppSpacing.xs),
                if (bundle.versions.isEmpty)
                  AppCard(
                    child: Text(
                      'No published version metadata available.',
                      style: theme.textTheme.bodySmall,
                    ),
                  )
                else
                  ...bundle.versions.map((v) => Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xs),
                        child: _VersionTile(version: v),
                      )),
                const SizedBox(height: AppSpacing.lg),
                Text(
                  'Related Amendments & Special Orders',
                  style: theme.textTheme.titleMedium,
                ),
                const SizedBox(height: AppSpacing.xs),
                relatedAsync.when(
                  loading: () => const Padding(
                    padding: EdgeInsets.all(AppSpacing.md),
                    child: Center(child: CircularProgressIndicator()),
                  ),
                  error: (err, _) => AppCard(
                    child: Text(
                      'Could not load related instruments: $err',
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                  data: (related) {
                    if (related.isEmpty) {
                      return AppCard(
                        child: Text(
                          'No permitted amendments or special orders linked to this document.',
                          style: theme.textTheme.bodySmall,
                        ),
                      );
                    }
                    return Column(
                      children: related
                          .map(
                            (item) => Padding(
                              padding:
                                  const EdgeInsets.only(bottom: AppSpacing.xs),
                              child: AppCard(
                                onTap: () {
                                  Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => DocumentDetailScreen(
                                        documentId: item.instrument.documentId,
                                        initialTitle: item.instrument.title,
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
                                          label: item.relationshipType
                                              .replaceAll('_', ' '),
                                          tone: BadgeTone.info,
                                          icon: Icons.link_rounded,
                                        ),
                                        const SizedBox(width: AppSpacing.xs),
                                        StatusBadge(
                                          label: item.isApplicableOnDate
                                              ? 'Currently Active'
                                              : 'Historical / Superseded',
                                          tone: item.isApplicableOnDate
                                              ? BadgeTone.success
                                              : BadgeTone.warning,
                                          icon: item.isApplicableOnDate
                                              ? Icons.verified_outlined
                                              : Icons.history_rounded,
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: AppSpacing.xs),
                                    Text(
                                      item.instrument.title,
                                      style: theme.textTheme.titleMedium,
                                    ),
                                    if (item.instrument.effectiveFrom != null)
                                      Padding(
                                        padding: const EdgeInsets.only(
                                          top: AppSpacing.xxs,
                                        ),
                                        child: Text(
                                          'Effective from ${item.instrument.effectiveFrom}',
                                          style: theme.textTheme.bodySmall,
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    );
                  },
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _VersionTile extends StatelessWidget {
  const _VersionTile({required this.version});

  final DocumentVersion version;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AppCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Version ${version.versionNumber}',
                  style: theme.textTheme.titleMedium,
                ),
                if (version.effectiveFrom != null ||
                    version.publicationDate != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      [
                        if (version.effectiveFrom != null)
                          'Effective ${version.effectiveFrom}',
                        if (version.effectiveTo != null)
                          'until ${version.effectiveTo}',
                        if (version.effectiveFrom == null &&
                            version.publicationDate != null)
                          'Published ${version.publicationDate}',
                      ].join(' · '),
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                if (version.notes != null && version.notes!.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: AppSpacing.xxs),
                    child: Text(version.notes!, style: theme.textTheme.bodySmall),
                  ),
              ],
            ),
          ),
          StatusBadge(
            label: version.status,
            tone: version.status == 'published'
                ? BadgeTone.success
                : BadgeTone.neutral,
          ),
        ],
      ),
    );
  }
}
