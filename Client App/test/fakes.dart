import 'package:massit_client_reader/core/storage/token_storage.dart';
import 'package:massit_client_reader/domain/models/document.dart';
import 'package:massit_client_reader/domain/models/user.dart';
import 'package:massit_client_reader/domain/repositories/auth_repository.dart';
import 'package:massit_client_reader/domain/repositories/reader_repository.dart';

class FakeTokenStorage implements TokenStorage {
  String? access;
  String? refresh;

  @override
  Future<void> clearTokens() async {
    access = null;
    refresh = null;
  }

  @override
  Future<String?> getAccessToken() async => access;

  @override
  Future<String?> getRefreshToken() async => refresh;

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    access = accessToken;
    refresh = refreshToken;
  }
}

class FakeAuthRepository implements AuthRepository {
  FakeAuthRepository({this.initialUser});

  User? initialUser;

  static const demoUser = User(
    id: 'user-1',
    email: 'reader@massit.test',
    fullName: 'Test Reader',
    roles: ['individual_user'],
    status: 'active',
  );

  @override
  Future<User> getCurrentUser() async {
    return initialUser ?? demoUser;
  }

  @override
  Future<AuthTokenResponse> login({
    required String email,
    required String password,
  }) async {
    return const AuthTokenResponse(
      accessToken: 'fake-access',
      refreshToken: 'fake-refresh',
      expiresIn: 900,
      user: demoUser,
    );
  }

  @override
  Future<void> logout({String? refreshToken}) async {}

  @override
  Future<AuthTokenResponse> refresh(String refreshToken) async {
    return const AuthTokenResponse(
      accessToken: 'fake-access-2',
      refreshToken: 'fake-refresh-2',
      expiresIn: 900,
      user: demoUser,
    );
  }
}

class FakeReaderRepository implements ReaderRepository {
  static const categories = [
    DocumentCategory(
      id: 'cat-1',
      name: 'Building Rules',
      slug: 'building-rules',
      createdAt: '2026-01-01T00:00:00Z',
    ),
    DocumentCategory(
      id: 'cat-2',
      name: 'Government Orders',
      slug: 'government-orders',
      createdAt: '2026-01-01T00:00:00Z',
    ),
  ];

  static const docs = [
    DocumentModel(
      id: 'doc-1',
      categoryId: 'cat-1',
      title: 'Kerala Panchayat Building Rules 2019',
      referenceNumber: 'G.O.(P) No. 78/2019/LSGD',
      issuingAuthority: 'LSGD Kerala',
      language: 'en',
      status: 'published',
      isPlatformWide: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    ),
    DocumentModel(
      id: 'doc-2',
      categoryId: 'cat-2',
      title: 'Access Permit Guidelines',
      referenceNumber: 'GO-2024-12',
      issuingAuthority: 'NHAI',
      language: 'mixed',
      status: 'published',
      isPlatformWide: false,
      createdAt: '2026-01-02T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    ),
  ];

  static const sampleIndex = [
    DigitalIndexEntry(
      anchorId: 'blk-1',
      level: 1,
      kind: 'chapter',
      title: 'CHAPTER I: PRELIMINARY',
      chapterRef: 'CHAPTER I: PRELIMINARY',
      pageStart: 1,
      pageEnd: 1,
    ),
    DigitalIndexEntry(
      anchorId: 'blk-1',
      level: 2,
      kind: 'section',
      title: 'Rule 1. Short title and commencement',
      chapterRef: 'CHAPTER I: PRELIMINARY',
      sectionRef: 'Rule 1. Short title and commencement',
      pageStart: 1,
      pageEnd: 1,
    ),
    DigitalIndexEntry(
      anchorId: 'tbl-1',
      level: 2,
      kind: 'table',
      title: 'Table 1: Minimum Setback Distances',
      chapterRef: 'CHAPTER I: PRELIMINARY',
      sectionRef: 'Rule 24. Setbacks',
      pageStart: 2,
      pageEnd: 2,
    ),
  ];

  static final sampleBlocks = [
    const DigitalBlock(
      anchorId: 'blk-1',
      order: 0,
      type: 'prose',
      chapterRef: 'CHAPTER I: PRELIMINARY',
      sectionRef: 'Rule 1. Short title and commencement',
      pageStart: 1,
      pageEnd: 1,
      language: 'en',
      content: 'These rules may be called the Kerala Panchayat Building Rules.',
    ),
    const DigitalBlock(
      anchorId: 'blk-2',
      order: 1,
      type: 'prose',
      chapterRef: 'CHAPTER I: PRELIMINARY',
      sectionRef: 'Rule 24. Setbacks',
      pageStart: 2,
      pageEnd: 2,
      language: 'en',
      content: 'Every residential plot shall maintain a front setback of 3.0 m.',
    ),
    const DigitalBlock(
      anchorId: 'tbl-1',
      order: 2,
      type: 'table',
      sectionRef: 'Rule 24. Setbacks',
      pageStart: 2,
      pageEnd: 2,
      language: 'en',
      content: 'Table 1: Minimum Setback Distances Group A1 Residential 3.0 m',
      table: DigitalTablePayload(
        id: 'tbl-id-1',
        tableIndex: 0,
        title: 'Table 1: Minimum Setback Distances',
        sectionRef: 'Rule 24. Setbacks',
        pageNumber: 2,
        headers: ['Occupancy', 'Front Setback'],
        rows: [
          ['Group A1 Residential', '3.0 m'],
        ],
        units: 'm',
        footnotes: 'Note: Corner plots require secondary clearance.',
        markdownRepresentation: '',
      ),
    ),
  ];

  @override
  Future<List<DocumentModel>> listAuthorizedDocuments() async => docs;

  @override
  Future<List<DocumentCategory>> listCategories() async => categories;

  @override
  Future<DigitalDocumentIndexBundle> getDocumentIndex(
    String documentId, {
    String? versionId,
  }) async {
    final doc = docs.firstWhere((d) => d.id == documentId);
    return DigitalDocumentIndexBundle(
      document: doc,
      version: DocumentVersion(
        id: 'ver-1',
        documentId: doc.id,
        versionNumber: '1.0',
        status: 'published',
      ),
      index: sampleIndex,
    );
  }

  @override
  Future<DigitalDocumentContentBundle> getDocumentContent(
    String documentId, {
    String? versionId,
  }) async {
    final doc = docs.firstWhere((d) => d.id == documentId);
    return DigitalDocumentContentBundle(
      document: doc,
      version: DocumentVersion(
        id: 'ver-1',
        documentId: doc.id,
        versionNumber: '1.0',
        status: 'published',
      ),
      versions: [
        DocumentVersion(
          id: 'ver-1',
          documentId: doc.id,
          versionNumber: '1.0',
          status: 'published',
        ),
      ],
      index: sampleIndex,
      blocks: sampleBlocks,
      stats: const DigitalDocumentStats(
        blockCount: 3,
        tableCount: 1,
        pageCount: 2,
        wordCount: 30,
      ),
    );
  }

  @override
  Future<List<RelatedInstrumentItem>> getRelatedInstruments(
    String documentId, {
    String? asOfDate,
  }) async {
    return const [];
  }

  @override
  Future<List<DocumentSearchHit>> searchDocuments(
    String query, {
    String? categoryId,
    String? language,
    int limit = 30,
  }) async {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return const [];
    return [
      const DocumentSearchHit(
        documentId: 'doc-1',
        documentTitle: 'Kerala Panchayat Building Rules 2019',
        categoryId: 'cat-1',
        referenceNumber: 'G.O.(P) No. 78/2019/LSGD',
        language: 'en',
        versionId: 'ver-1',
        versionNumber: '1.0',
        anchorId: 'blk-2',
        matchKind: 'prose',
        chapterRef: 'CHAPTER I: PRELIMINARY',
        sectionRef: 'Rule 24. Setbacks',
        pageNumber: 2,
        snippet: 'Every residential plot shall maintain a front setback of 3.0 m.',
        score: 1.4,
      ),
    ];
  }
}

