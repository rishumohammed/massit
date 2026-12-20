import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/models/document.dart';
import '../auth/auth_controller.dart';

final authorizedDocumentsProvider =
    FutureProvider<List<DocumentModel>>((ref) async {
  return ref.watch(documentRepositoryProvider).listAuthorizedDocuments();
});

final documentCategoriesProvider =
    FutureProvider<List<DocumentCategory>>((ref) async {
  return ref.watch(documentRepositoryProvider).listCategories();
});

final documentDetailsProvider =
    FutureProvider.family<DocumentDetailsBundle, String>((ref, docId) async {
  return ref.watch(documentRepositoryProvider).getDocumentDetails(docId);
});

final documentRelatedProvider =
    FutureProvider.family<List<RelatedInstrumentItem>, String>(
        (ref, docId) async {
  return ref.watch(documentRepositoryProvider).getRelatedInstruments(docId);
});

final documentPdfBytesProvider =
    FutureProvider.family<Uint8List, String>((ref, docId) async {
  return ref.watch(documentRepositoryProvider).downloadDocumentFile(docId);
});
