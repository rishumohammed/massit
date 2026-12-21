/// Category from `GET /api/v1/documents/categories`.
class DocumentCategory {
  const DocumentCategory({
    required this.id,
    required this.name,
    required this.slug,
    this.description,
    required this.createdAt,
  });

  final String id;
  final String name;
  final String slug;
  final String? description;
  final String createdAt;

  factory DocumentCategory.fromJson(Map<String, dynamic> json) {
    return DocumentCategory(
      id: json['id'] as String,
      name: json['name'] as String,
      slug: json['slug'] as String,
      description: json['description'] as String?,
      createdAt: (json['createdAt'] as String?) ?? '',
    );
  }
}

/// Document item aligned with `Document` in Backend.
class DocumentModel {
  const DocumentModel({
    required this.id,
    this.categoryId,
    required this.title,
    this.referenceNumber,
    this.issuingAuthority,
    required this.language,
    required this.status,
    required this.isPlatformWide,
    this.publishedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String? categoryId;
  final String title;
  final String? referenceNumber;
  final String? issuingAuthority;
  final String language;
  final String status;
  final bool isPlatformWide;
  final String? publishedAt;
  final String createdAt;
  final String updatedAt;

  factory DocumentModel.fromJson(Map<String, dynamic> json) {
    return DocumentModel(
      id: json['id'] as String,
      categoryId: json['categoryId'] as String?,
      title: json['title'] as String,
      referenceNumber: json['referenceNumber'] as String?,
      issuingAuthority: json['issuingAuthority'] as String?,
      language: (json['language'] as String?) ?? 'en',
      status: (json['status'] as String?) ?? 'published',
      isPlatformWide: (json['isPlatformWide'] as bool?) ?? false,
      publishedAt: json['publishedAt'] as String?,
      createdAt: (json['createdAt'] as String?) ?? '',
      updatedAt: (json['updatedAt'] as String?) ?? '',
    );
  }
}

/// Document version aligned with `DocumentVersion`.
class DocumentVersion {
  const DocumentVersion({
    required this.id,
    required this.documentId,
    required this.versionNumber,
    this.publicationDate,
    this.effectiveFrom,
    this.effectiveTo,
    this.supersessionDate,
    required this.status,
    this.notes,
  });

  final String id;
  final String documentId;
  final String versionNumber;
  final String? publicationDate;
  final String? effectiveFrom;
  final String? effectiveTo;
  final String? supersessionDate;
  final String status;
  final String? notes;

  factory DocumentVersion.fromJson(Map<String, dynamic> json) {
    return DocumentVersion(
      id: json['id'] as String,
      documentId: json['documentId'] as String,
      versionNumber: json['versionNumber'] as String,
      publicationDate: json['publicationDate'] as String?,
      effectiveFrom: json['effectiveFrom'] as String?,
      effectiveTo: json['effectiveTo'] as String?,
      supersessionDate: json['supersessionDate'] as String?,
      status: (json['status'] as String?) ?? 'published',
      notes: json['notes'] as String?,
    );
  }
}

/// Regulatory instrument linked to a document.
class RegulatoryInstrument {
  const RegulatoryInstrument({
    required this.id,
    required this.documentId,
    this.documentVersionId,
    required this.instrumentType,
    required this.title,
    this.referenceNumber,
    this.issuingAuthority,
    this.publicationDate,
    this.effectiveFrom,
    this.effectiveTo,
    this.supersessionDate,
    this.jurisdiction,
    this.applicabilityNotes,
    required this.reviewStatus,
  });

  final String id;
  final String documentId;
  final String? documentVersionId;
  final String instrumentType;
  final String title;
  final String? referenceNumber;
  final String? issuingAuthority;
  final String? publicationDate;
  final String? effectiveFrom;
  final String? effectiveTo;
  final String? supersessionDate;
  final String? jurisdiction;
  final String? applicabilityNotes;
  final String reviewStatus;

  factory RegulatoryInstrument.fromJson(Map<String, dynamic> json) {
    return RegulatoryInstrument(
      id: json['id'] as String,
      documentId: json['documentId'] as String,
      documentVersionId: json['documentVersionId'] as String?,
      instrumentType:
          (json['instrumentType'] as String?) ?? 'principal_regulation',
      title: json['title'] as String,
      referenceNumber: json['referenceNumber'] as String?,
      issuingAuthority: json['issuingAuthority'] as String?,
      publicationDate: json['publicationDate'] as String?,
      effectiveFrom: json['effectiveFrom'] as String?,
      effectiveTo: json['effectiveTo'] as String?,
      supersessionDate: json['supersessionDate'] as String?,
      jurisdiction: json['jurisdiction'] as String?,
      applicabilityNotes: json['applicabilityNotes'] as String?,
      reviewStatus: (json['reviewStatus'] as String?) ?? 'approved',
    );
  }
}

/// Related regulatory instrument view from `GET /api/v1/documents/:id/related`.
class RelatedInstrumentItem {
  const RelatedInstrumentItem({
    required this.instrument,
    required this.relationshipType,
    required this.direction,
    this.relationshipDescription,
    required this.isApplicableOnDate,
  });

  final RegulatoryInstrument instrument;
  final String relationshipType;
  final String direction;
  final String? relationshipDescription;
  final bool isApplicableOnDate;

  factory RelatedInstrumentItem.fromJson(Map<String, dynamic> json) {
    final rel = json['relationship'] as Map<String, dynamic>? ?? const {};
    return RelatedInstrumentItem(
      instrument: RegulatoryInstrument.fromJson(
        json['instrument'] as Map<String, dynamic>,
      ),
      relationshipType: (rel['relationshipType'] as String?) ?? 'relates_to',
      direction: (json['direction'] as String?) ?? 'outgoing',
      relationshipDescription: rel['description'] as String?,
      isApplicableOnDate: (json['isApplicableOnDate'] as bool?) ?? true,
    );
  }
}

/// Hierarchical Table-of-Contents entry returned by `/index` & `/content`.
class DigitalIndexEntry {
  const DigitalIndexEntry({
    required this.anchorId,
    required this.level,
    required this.kind,
    required this.title,
    this.chapterRef,
    this.sectionRef,
    required this.pageStart,
    required this.pageEnd,
  });

  final String anchorId;
  final int level;
  final String kind; // chapter | section | table | page
  final String title;
  final String? chapterRef;
  final String? sectionRef;
  final int pageStart;
  final int pageEnd;

  factory DigitalIndexEntry.fromJson(Map<String, dynamic> json) {
    return DigitalIndexEntry(
      anchorId: json['anchorId'] as String,
      level: (json['level'] as num?)?.toInt() ?? 1,
      kind: (json['kind'] as String?) ?? 'section',
      title: (json['title'] as String?) ?? '',
      chapterRef: json['chapterRef'] as String?,
      sectionRef: json['sectionRef'] as String?,
      pageStart: (json['pageStart'] as num?)?.toInt() ?? 1,
      pageEnd: (json['pageEnd'] as num?)?.toInt() ?? 1,
    );
  }
}

/// Structured table payload rendered natively inside the digital reader.
class DigitalTablePayload {
  const DigitalTablePayload({
    required this.id,
    required this.tableIndex,
    this.title,
    this.sectionRef,
    required this.pageNumber,
    required this.headers,
    required this.rows,
    this.units,
    this.footnotes,
    required this.markdownRepresentation,
  });

  final String id;
  final int tableIndex;
  final String? title;
  final String? sectionRef;
  final int pageNumber;
  final List<String> headers;
  final List<List<String>> rows;
  final String? units;
  final String? footnotes;
  final String markdownRepresentation;

  factory DigitalTablePayload.fromJson(Map<String, dynamic> json) {
    final rawHeaders = json['headers'] as List<dynamic>? ?? const [];
    final rawRows = json['rows'] as List<dynamic>? ?? const [];
    return DigitalTablePayload(
      id: json['id'] as String,
      tableIndex: (json['tableIndex'] as num?)?.toInt() ?? 0,
      title: json['title'] as String?,
      sectionRef: json['sectionRef'] as String?,
      pageNumber: (json['pageNumber'] as num?)?.toInt() ?? 1,
      headers: rawHeaders.map((e) => e.toString()).toList(growable: false),
      rows: rawRows
          .map(
            (r) => (r as List<dynamic>)
                .map((cell) => cell.toString())
                .toList(growable: false),
          )
          .toList(growable: false),
      units: json['units'] as String?,
      footnotes: json['footnotes'] as String?,
      markdownRepresentation:
          (json['markdownRepresentation'] as String?) ?? '',
    );
  }
}

/// Clean digital block (prose or structured table) with deterministic anchor ID.
class DigitalBlock {
  const DigitalBlock({
    required this.anchorId,
    required this.order,
    required this.type,
    this.chapterRef,
    this.sectionRef,
    this.subsectionRef,
    this.clauseRef,
    required this.pageStart,
    required this.pageEnd,
    required this.language,
    required this.content,
    this.contentMalayalam,
    this.table,
  });

  final String anchorId;
  final int order;
  final String type; // prose | table
  final String? chapterRef;
  final String? sectionRef;
  final String? subsectionRef;
  final String? clauseRef;
  final int pageStart;
  final int pageEnd;
  final String language;
  final String content;
  final String? contentMalayalam;
  final DigitalTablePayload? table;

  factory DigitalBlock.fromJson(Map<String, dynamic> json) {
    final rawTable = json['table'] as Map<String, dynamic>?;
    return DigitalBlock(
      anchorId: json['anchorId'] as String,
      order: (json['order'] as num?)?.toInt() ?? 0,
      type: (json['type'] as String?) ?? 'prose',
      chapterRef: json['chapterRef'] as String?,
      sectionRef: json['sectionRef'] as String?,
      subsectionRef: json['subsectionRef'] as String?,
      clauseRef: json['clauseRef'] as String?,
      pageStart: (json['pageStart'] as num?)?.toInt() ?? 1,
      pageEnd: (json['pageEnd'] as num?)?.toInt() ?? 1,
      language: (json['language'] as String?) ?? 'en',
      content: (json['content'] as String?) ?? '',
      contentMalayalam: json['contentMalayalam'] as String?,
      table: rawTable != null ? DigitalTablePayload.fromJson(rawTable) : null,
    );
  }

  /// Checks whether this block contains the query in prose, refs, or table cells.
  bool matchesQuery(String query) {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) return false;
    if (content.toLowerCase().contains(q)) return true;
    if (contentMalayalam?.toLowerCase().contains(q) ?? false) return true;
    if (chapterRef?.toLowerCase().contains(q) ?? false) return true;
    if (sectionRef?.toLowerCase().contains(q) ?? false) return true;
    return false;
  }
}

class DigitalDocumentStats {
  const DigitalDocumentStats({
    required this.blockCount,
    required this.tableCount,
    required this.pageCount,
    required this.wordCount,
  });

  final int blockCount;
  final int tableCount;
  final int pageCount;
  final int wordCount;

  factory DigitalDocumentStats.fromJson(Map<String, dynamic> json) {
    return DigitalDocumentStats(
      blockCount: (json['blockCount'] as num?)?.toInt() ?? 0,
      tableCount: (json['tableCount'] as num?)?.toInt() ?? 0,
      pageCount: (json['pageCount'] as num?)?.toInt() ?? 0,
      wordCount: (json['wordCount'] as num?)?.toInt() ?? 0,
    );
  }
}

class DigitalDocumentIndexBundle {
  const DigitalDocumentIndexBundle({
    required this.document,
    this.version,
    required this.index,
  });

  final DocumentModel document;
  final DocumentVersion? version;
  final List<DigitalIndexEntry> index;

  factory DigitalDocumentIndexBundle.fromJson(Map<String, dynamic> json) {
    final rawVer = json['version'] as Map<String, dynamic>?;
    final rawIndex = json['index'] as List<dynamic>? ?? const [];
    return DigitalDocumentIndexBundle(
      document:
          DocumentModel.fromJson(json['document'] as Map<String, dynamic>),
      version: rawVer != null ? DocumentVersion.fromJson(rawVer) : null,
      index: rawIndex
          .map((e) => DigitalIndexEntry.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
    );
  }
}

class DigitalDocumentContentBundle {
  const DigitalDocumentContentBundle({
    required this.document,
    this.version,
    required this.versions,
    required this.index,
    required this.blocks,
    required this.stats,
  });

  final DocumentModel document;
  final DocumentVersion? version;
  final List<DocumentVersion> versions;
  final List<DigitalIndexEntry> index;
  final List<DigitalBlock> blocks;
  final DigitalDocumentStats stats;

  factory DigitalDocumentContentBundle.fromJson(Map<String, dynamic> json) {
    final rawVer = json['version'] as Map<String, dynamic>?;
    final rawVersions = json['versions'] as List<dynamic>? ?? const [];
    final rawIndex = json['index'] as List<dynamic>? ?? const [];
    final rawBlocks = json['blocks'] as List<dynamic>? ?? const [];
    final rawStats = json['stats'] as Map<String, dynamic>? ?? const {};
    return DigitalDocumentContentBundle(
      document:
          DocumentModel.fromJson(json['document'] as Map<String, dynamic>),
      version: rawVer != null ? DocumentVersion.fromJson(rawVer) : null,
      versions: rawVersions
          .map((e) => DocumentVersion.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      index: rawIndex
          .map((e) => DigitalIndexEntry.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      blocks: rawBlocks
          .map((e) => DigitalBlock.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      stats: DigitalDocumentStats.fromJson(rawStats),
    );
  }
}

class DocumentSearchHit {
  const DocumentSearchHit({
    required this.documentId,
    required this.documentTitle,
    this.categoryId,
    this.referenceNumber,
    required this.language,
    this.versionId,
    this.versionNumber,
    this.anchorId,
    required this.matchKind,
    this.chapterRef,
    this.sectionRef,
    this.pageNumber,
    required this.snippet,
    required this.score,
  });

  final String documentId;
  final String documentTitle;
  final String? categoryId;
  final String? referenceNumber;
  final String language;
  final String? versionId;
  final String? versionNumber;
  final String? anchorId;
  final String matchKind; // metadata | prose | table
  final String? chapterRef;
  final String? sectionRef;
  final int? pageNumber;
  final String snippet;
  final double score;

  factory DocumentSearchHit.fromJson(Map<String, dynamic> json) {
    return DocumentSearchHit(
      documentId: json['documentId'] as String,
      documentTitle: (json['documentTitle'] as String?) ?? '',
      categoryId: json['categoryId'] as String?,
      referenceNumber: json['referenceNumber'] as String?,
      language: (json['language'] as String?) ?? 'en',
      versionId: json['versionId'] as String?,
      versionNumber: json['versionNumber'] as String?,
      anchorId: json['anchorId'] as String?,
      matchKind: (json['matchKind'] as String?) ?? 'prose',
      chapterRef: json['chapterRef'] as String?,
      sectionRef: json['sectionRef'] as String?,
      pageNumber: (json['pageNumber'] as num?)?.toInt(),
      snippet: (json['snippet'] as String?) ?? '',
      score: (json['score'] as num?)?.toDouble() ?? 0.0,
    );
  }
}

