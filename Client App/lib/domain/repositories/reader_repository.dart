import '../models/document.dart';

abstract class ReaderRepository {
  Future<List<DocumentModel>> listAuthorizedDocuments();

  Future<List<DocumentCategory>> listCategories();

  Future<DigitalDocumentIndexBundle> getDocumentIndex(
    String documentId, {
    String? versionId,
  });

  Future<DigitalDocumentContentBundle> getDocumentContent(
    String documentId, {
    String? versionId,
  });

  Future<List<RelatedInstrumentItem>> getRelatedInstruments(
    String documentId, {
    String? asOfDate,
  });

  Future<List<DocumentSearchHit>> searchDocuments(
    String query, {
    String? categoryId,
    String? language,
    int limit = 30,
  });
}

