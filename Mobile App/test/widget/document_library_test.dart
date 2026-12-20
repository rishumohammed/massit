import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:massit_document_assistant/core/theme/app_theme.dart';
import 'package:massit_document_assistant/features/auth/auth_controller.dart';
import 'package:massit_document_assistant/features/documents/pdf_viewer_screen.dart';
import 'package:massit_document_assistant/features/home/document_library_screen.dart';

import '../fakes.dart';

void main() {
  testWidgets('DocumentLibraryScreen filters English and Malayalam documents',
      (tester) async {
    final docRepo = FakeDocumentRepository();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentRepositoryProvider.overrideWithValue(docRepo),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const DocumentLibraryScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Kerala Municipality Building Rules 2019'), findsOneWidget);
    expect(find.text('കെട്ടിട നിർമ്മാണ ഭേദഗതി ഉത്തരവ് 2024'), findsOneWidget);

    // Search filter narrows to Malayalam document
    await tester.enterText(
      find.byKey(const Key('library_search_field')),
      'GO-ML-2024',
    );
    await tester.pumpAndSettle();

    expect(find.text('Kerala Municipality Building Rules 2019'), findsNothing);
    expect(find.text('കെട്ടിട നിർമ്മാണ ഭേദഗതി ഉത്തരവ് 2024'), findsOneWidget);
  });

  testWidgets('PdfViewerScreen shows safe error when document access is revoked',
      (tester) async {
    final docRepo = FakeDocumentRepository()..denyPdfAccess = true;

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          documentRepositoryProvider.overrideWithValue(docRepo),
        ],
        child: MaterialApp(
          theme: AppTheme.light,
          home: const PdfViewerScreen(
            documentId: 'doc-1',
            documentTitle: 'KMBR 2019',
            initialPage: 14,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Document Access Revoked'), findsOneWidget);
    expect(
      find.text(
        'Your account no longer has permission to view this source document.',
      ),
      findsOneWidget,
    );
  });
}
