import 'dart:typed_data';

import '../models/document.dart';

abstract class DocumentRepository {
  Future<List<DocumentModel>> listAuthorizedDocuments();

  Future<List<DocumentCategory>> listCategories();

  Future<DocumentDetailsBundle> getDocumentDetails(String documentId);

  Future<List<DocumentVersion>> getDocumentVersions(String documentId);

  Future<List<RelatedInstrumentItem>> getRelatedInstruments(
    String documentId, {
    String? asOfDate,
  });

  Future<Uint8List> downloadDocumentFile(String documentId);
}
