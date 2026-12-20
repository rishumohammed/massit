import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../../core/network/api_client.dart';
import '../../domain/models/document.dart';
import '../../domain/repositories/document_repository.dart';

class RemoteDocumentRepository implements DocumentRepository {
  RemoteDocumentRepository(this._apiClient);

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
  Future<DocumentDetailsBundle> getDocumentDetails(String documentId) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/$documentId',
      );
      return DocumentDetailsBundle.fromJson(response.data!);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }

  @override
  Future<List<DocumentVersion>> getDocumentVersions(String documentId) async {
    try {
      final response = await _apiClient.rawDio.get<Map<String, dynamic>>(
        '/documents/$documentId/versions',
      );
      final rawList = response.data!['versions'] as List<dynamic>? ?? const [];
      return rawList
          .map((e) => DocumentVersion.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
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
  Future<Uint8List> downloadDocumentFile(String documentId) async {
    try {
      final response = await _apiClient.rawDio.get<List<int>>(
        '/documents/$documentId/file',
        options: Options(responseType: ResponseType.bytes),
      );
      final bytes = response.data ?? const <int>[];
      return Uint8List.fromList(bytes);
    } catch (err) {
      throw ApiClient.mapDioError(err);
    }
  }
}
