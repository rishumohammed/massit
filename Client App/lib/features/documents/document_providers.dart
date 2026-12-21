import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/models/document.dart';
import '../auth/auth_controller.dart';

final authorizedDocumentsProvider =
    FutureProvider<List<DocumentModel>>((ref) async {
  return ref.watch(readerRepositoryProvider).listAuthorizedDocuments();
});

final documentCategoriesProvider =
    FutureProvider<List<DocumentCategory>>((ref) async {
  return ref.watch(readerRepositoryProvider).listCategories();
});

typedef DocumentVersionKey = ({String documentId, String? versionId});

final documentIndexProvider =
    FutureProvider.family<DigitalDocumentIndexBundle, DocumentVersionKey>(
        (ref, key) async {
  return ref.watch(readerRepositoryProvider).getDocumentIndex(
        key.documentId,
        versionId: key.versionId,
      );
});

final documentContentProvider =
    FutureProvider.family<DigitalDocumentContentBundle, DocumentVersionKey>(
        (ref, key) async {
  return ref.watch(readerRepositoryProvider).getDocumentContent(
        key.documentId,
        versionId: key.versionId,
      );
});

final documentRelatedProvider =
    FutureProvider.family<List<RelatedInstrumentItem>, String>(
        (ref, docId) async {
  return ref.watch(readerRepositoryProvider).getRelatedInstruments(docId);
});

