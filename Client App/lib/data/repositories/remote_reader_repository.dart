import '../../core/network/api_client.dart';
import '../../domain/models/document.dart';
import '../../domain/repositories/reader_repository.dart';

class RemoteReaderRepository implements ReaderRepository {
  RemoteReaderRepository(this._apiClient);

  final ApiClient _apiClient;

  @override
  Future<List<DocumentModel>> listAuthorizedDocuments() async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents',
      );
      final rawList = response.data!['documents'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => DocumentModel.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<List<DocumentCategory>> listCategories() async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/categories',
      );
      final rawList =
          response.data!['categories'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => DocumentCategory.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<DigitalDocumentIndexBundle> getDocumentIndex(
    String documentId, {
    String? versionId,
  }) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/$documentId/index',
        queryParameters: {
          if (versionId != null) 'versionId': versionId,
        },
      );
      return DigitalDocumentIndexBundle.fromJson(response.data!);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<DigitalDocumentContentBundle> getDocumentContent(
    String documentId, {
    String? versionId,
  }) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/$documentId/content',
        queryParameters: {
          if (versionId != null) 'versionId': versionId,
        },
      );
      return DigitalDocumentContentBundle.fromJson(response.data!);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<List<RelatedInstrumentItem>> getRelatedInstruments(
    String documentId, {
    String? asOfDate,
  }) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/$documentId/related',
        queryParameters: {
          if (asOfDate != null) 'asOfDate': asOfDate,
        },
      );
      final rawList = response.data!['related'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => RelatedInstrumentItem.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<List<DocumentSearchHit>> searchDocuments(
    String query, {
    String? categoryId,
    String? language,
    int limit = 30,
  }) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/search',
        queryParameters: {
          'q': query.trim(),
          if (categoryId != null) 'categoryId': categoryId,
          if (language != null) 'language': language,
          'limit': limit,
        },
      );
      final rawList = response.data!['results'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => DocumentSearchHit.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }
}

