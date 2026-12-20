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
      instrumentType: (json['instrumentType'] as String?) ?? 'principal_regulation',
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

/// Combined payload returned by `GET /api/v1/documents/:id`.
class DocumentDetailsBundle {
  const DocumentDetailsBundle({
    required this.document,
    required this.versions,
    required this.instruments,
  });

  final DocumentModel document;
  final List<DocumentVersion> versions;
  final List<RegulatoryInstrument> instruments;

  factory DocumentDetailsBundle.fromJson(Map<String, dynamic> json) {
    final rawVersions = json['versions'] as List<dynamic>? ?? const [];
    final rawInstruments = json['instruments'] as List<dynamic>? ?? const [];
    return DocumentDetailsBundle(
      document: DocumentModel.fromJson(
        json['document'] as Map<String, dynamic>,
      ),
      versions: rawVersions
          .map((e) => DocumentVersion.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
      instruments: rawInstruments
          .map((e) => RegulatoryInstrument.fromJson(e as Map<String, dynamic>))
          .toList(growable: false),
    );
  }
}
