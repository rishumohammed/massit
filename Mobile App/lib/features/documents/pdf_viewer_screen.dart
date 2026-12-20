import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:pdfrx/pdfrx.dart';

import '../../core/network/api_exceptions.dart';
import '../../core/theme/app_spacing.dart';
import '../../core/widgets/error_state_view.dart';
import '../../core/widgets/status_badge.dart';
import 'document_providers.dart';

/// Builder hook so widget tests can substitute a lightweight PDF canvas.
typedef PdfCanvasBuilder = Widget Function(
  BuildContext context,
  Uint8List bytes,
  int initialPage,
  ValueChanged<int> onPageChanged,
  void Function(void Function(int page) jumpFn) onRegisterJump,
);

/// In-app PDF Viewer (Screen 9 of Section 8.1) with cited-page jump and
/// explicit safe error handling if document access was revoked (403/404).
class PdfViewerScreen extends ConsumerStatefulWidget {
  const PdfViewerScreen({
    super.key,
    required this.documentId,
    required this.documentTitle,
    this.initialPage = 1,
    this.sectionLabel,
    this.pdfCanvasBuilder,
  });

  final String documentId;
  final String documentTitle;
  final int initialPage;
  final String? sectionLabel;
  final PdfCanvasBuilder? pdfCanvasBuilder;

  @override
  ConsumerState<PdfViewerScreen> createState() => _PdfViewerScreenState();
}

class _PdfViewerScreenState extends ConsumerState<PdfViewerScreen> {
  final PdfViewerController _controller = PdfViewerController();
  late int _currentPage;
  int _totalPages = 0;
  void Function(int page)? _jumpOverride;

  @override
  void initState() {
    super.initState();
    _currentPage = widget.initialPage < 1 ? 1 : widget.initialPage;
  }

  void _goToPage(int page) {
    final target = page < 1 ? 1 : page;
    if (_jumpOverride != null) {
      _jumpOverride!(target);
    } else if (_controller.isReady) {
      _controller.goToPage(pageNumber: target);
    }
    setState(() => _currentPage = target);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final pdfAsync = ref.watch(documentPdfBytesProvider(widget.documentId));

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              widget.documentTitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.titleMedium,
            ),
            if (widget.sectionLabel != null && widget.sectionLabel!.isNotEmpty)
              Text(
                widget.sectionLabel!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodySmall,
              ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: Center(
              child: StatusBadge(
                label: _totalPages > 0
                    ? 'p. $_currentPage / $_totalPages'
                    : 'Page $_currentPage',
                tone: BadgeTone.info,
                icon: Icons.bookmark_outline_rounded,
              ),
            ),
          ),
        ],
      ),
      body: pdfAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (err, _) {
          final apiErr = err is ApiException ? err : null;
          final revoked = apiErr?.isForbidden == true;
          final missing = apiErr?.isNotFound == true;
          return ErrorStateView(
            icon: revoked
                ? Icons.lock_outline_rounded
                : Icons.picture_as_pdf_outlined,
            title: revoked
                ? 'Document Access Revoked'
                : missing
                    ? 'Document Unavailable'
                    : 'Unable to Load PDF',
            message: revoked
                ? 'Your account no longer has permission to view this source document.'
                : (apiErr?.message ?? err.toString()),
            onRetry: revoked
                ? null
                : () => ref.invalidate(
                      documentPdfBytesProvider(widget.documentId),
                    ),
          );
        },
        data: (bytes) {
          if (widget.pdfCanvasBuilder != null) {
            return widget.pdfCanvasBuilder!(
              context,
              bytes,
              _currentPage,
              (page) => setState(() => _currentPage = page),
              (jumpFn) => _jumpOverride = jumpFn,
            );
          }

          return PdfViewer.data(
            bytes,
            sourceName: '${widget.documentId}.pdf',
            controller: _controller,
            params: PdfViewerParams(
              onViewerReady: (document, controller) {
                setState(() => _totalPages = document.pages.length);
                if (_currentPage > 1 && _currentPage <= document.pages.length) {
                  controller.goToPage(pageNumber: _currentPage);
                }
              },
              onPageChanged: (pageNumber) {
                if (pageNumber != null && mounted) {
                  setState(() => _currentPage = pageNumber);
                }
              },
            ),
          );
        },
      ),
      bottomNavigationBar: pdfAsync.hasValue
          ? SafeArea(
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.md,
                  vertical: AppSpacing.xs,
                ),
                decoration: BoxDecoration(
                  color: theme.colorScheme.surface,
                  border: Border(
                    top: BorderSide(color: theme.dividerColor, width: 0.6),
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    IconButton(
                      tooltip: 'Previous page',
                      onPressed: _currentPage > 1
                          ? () => _goToPage(_currentPage - 1)
                          : null,
                      icon: const Icon(Icons.chevron_left_rounded),
                    ),
                    Text(
                      _totalPages > 0
                          ? 'Page $_currentPage of $_totalPages'
                          : 'Page $_currentPage',
                      style: theme.textTheme.labelLarge,
                    ),
                    IconButton(
                      tooltip: 'Next page',
                      onPressed:
                          (_totalPages == 0 || _currentPage < _totalPages)
                              ? () => _goToPage(_currentPage + 1)
                              : null,
                      icon: const Icon(Icons.chevron_right_rounded),
                    ),
                  ],
                ),
              ),
            )
          : null,
    );
  }
}
