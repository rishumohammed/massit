import crypto from 'node:crypto';
import path from 'node:path';
import type {
  DefaultAccessPolicy,
  Document,
  DocumentCategory,
  DocumentFile,
  DocumentProcessingJob,
  DocumentStatus,
  DocumentVersion,
  IDatabaseAdapter,
  IngestionInput,
  IngestionResult,
  LanguageCode,
} from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  LocalDiskStorageAdapter,
  type IObjectStorageAdapter,
} from './storageAdapter.js';

export interface IIngestionRunner {
  ingest(input: IngestionInput): Promise<IngestionResult>;
}

export interface UploadDocumentInput {
  title: string;
  categoryId?: string | null;
  referenceNumber?: string | null;
  issuingAuthority?: string | null;
  language?: LanguageCode;
  defaultAccessPolicy?: DefaultAccessPolicy;
  isPlatformWide?: boolean;
  versionNumber?: string;
  publicationDate?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  notes?: string | null;
  instrumentId?: string | null;
  autoPublish?: boolean;
  file: {
    buffer: Buffer;
    originalname: string;
    mimetype: string;
  };
}

export class DocumentService {
  private readonly storage: IObjectStorageAdapter;
  private readonly ingestionRunner?: IIngestionRunner;

  constructor(
    private readonly db: IDatabaseAdapter,
    options: {
      storageDir?: string;
      storageAdapter?: IObjectStorageAdapter;
      ingestionRunner?: IIngestionRunner;
    } = {},
  ) {
    this.storage =
      options.storageAdapter ??
      new LocalDiskStorageAdapter(options.storageDir ?? path.resolve(process.cwd(), 'storage'));
    this.ingestionRunner = options.ingestionRunner;
  }

  private async persistFile(storageKey: string, buffer: Buffer, mimeType?: string): Promise<void> {
    await this.storage.putObject(storageKey, buffer, mimeType);
  }

  async readStoredFile(storageKey: string): Promise<Buffer> {
    return this.storage.getObject(storageKey);
  }

  async listCategories(): Promise<DocumentCategory[]> {
    return this.db.listDocumentCategories();
  }

  async createCategory(
    name: string,
    slug: string,
    description?: string | null,
  ): Promise<DocumentCategory> {
    return this.db.createDocumentCategory({
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      description: description ?? null,
    });
  }

  async uploadDocument(
    input: UploadDocumentInput,
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<{
    document: Document;
    version: DocumentVersion;
    file: DocumentFile;
    ingestion?: IngestionResult;
  }> {
    const sha256Checksum = crypto
      .createHash('sha256')
      .update(input.file.buffer)
      .digest('hex');

    const defaultPolicySetting = await this.db.getSystemSetting('default_document_access_policy');
    const configuredDefaultPolicy: DefaultAccessPolicy =
      input.defaultAccessPolicy ??
      (defaultPolicySetting?.value === 'allow' ? 'allow' : 'deny');

    const document = await this.db.createDocument({
      categoryId: input.categoryId ?? null,
      title: input.title.trim(),
      referenceNumber: input.referenceNumber ?? null,
      issuingAuthority: input.issuingAuthority ?? null,
      language: input.language ?? 'en',
      status: input.autoPublish ? 'published' : 'processing',
      defaultAccessPolicy: configuredDefaultPolicy,
      isPlatformWide: Boolean(input.isPlatformWide),
      createdBy: actorUserId,
      publishedAt: input.autoPublish ? new Date().toISOString() : null,
    });

    const version = await this.db.createDocumentVersion({
      documentId: document.id,
      versionNumber: input.versionNumber ?? '1.0',
      publicationDate: input.publicationDate ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      supersessionDate: null,
      status: input.autoPublish ? 'published' : 'processing',
      notes: input.notes ?? null,
      approvedBy: input.autoPublish ? actorUserId : null,
      approvedAt: input.autoPublish ? new Date().toISOString() : null,
    });

    const safeFilename = path.basename(input.file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `${document.id}/${version.id}/${Date.now()}-${safeFilename}`;
    await this.persistFile(storageKey, input.file.buffer);

    const fileRecord = await this.db.createDocumentFile({
      documentVersionId: version.id,
      storageKey,
      originalFilename: input.file.originalname,
      mimeType: input.file.mimetype,
      sizeBytes: input.file.buffer.length,
      sha256Checksum,
      pageCount: null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'document.upload',
      resourceType: 'document',
      resourceId: document.id,
      details: {
        title: document.title,
        versionId: version.id,
        versionNumber: version.versionNumber,
        filename: fileRecord.originalFilename,
        sizeBytes: fileRecord.sizeBytes,
      },
      ipAddress,
    });

    let ingestion: IngestionResult | undefined;
    if (this.ingestionRunner) {
      ingestion = await this.ingestionRunner.ingest({
        documentId: document.id,
        documentVersionId: version.id,
        documentFileId: fileRecord.id,
        instrumentId: input.instrumentId ?? null,
        buffer: input.file.buffer,
        mimeType: input.file.mimetype,
        originalFilename: input.file.originalname,
        languageHint: input.language ?? 'en',
        autoPublish: input.autoPublish ?? false,
      });
    }

    const latestDoc = (await this.db.getDocumentById(document.id)) ?? document;
    const latestVer = (await this.db.getDocumentVersionById(version.id)) ?? version;

    return {
      document: latestDoc,
      version: latestVer,
      file: fileRecord,
      ...(ingestion ? { ingestion } : {}),
    };
  }

  async addDocumentVersion(
    documentId: string,
    input: {
      versionNumber: string;
      publicationDate?: string | null;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
      notes?: string | null;
      autoPublish?: boolean;
      file: {
        buffer: Buffer;
        originalname: string;
        mimetype: string;
      };
    },
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<{
    version: DocumentVersion;
    file: DocumentFile;
    ingestion?: IngestionResult;
  }> {
    const doc = await this.db.getDocumentById(documentId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const sha256Checksum = crypto
      .createHash('sha256')
      .update(input.file.buffer)
      .digest('hex');

    const version = await this.db.createDocumentVersion({
      documentId,
      versionNumber: input.versionNumber,
      publicationDate: input.publicationDate ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      supersessionDate: null,
      status: input.autoPublish ? 'published' : 'processing',
      notes: input.notes ?? null,
      approvedBy: input.autoPublish ? actorUserId : null,
      approvedAt: input.autoPublish ? new Date().toISOString() : null,
    });

    const safeFilename = path.basename(input.file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `${documentId}/${version.id}/${Date.now()}-${safeFilename}`;
    await this.persistFile(storageKey, input.file.buffer);

    const fileRecord = await this.db.createDocumentFile({
      documentVersionId: version.id,
      storageKey,
      originalFilename: input.file.originalname,
      mimeType: input.file.mimetype,
      sizeBytes: input.file.buffer.length,
      sha256Checksum,
      pageCount: null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'document_version.create',
      resourceType: 'document_version',
      resourceId: version.id,
      details: { documentId, versionNumber: version.versionNumber },
      ipAddress,
    });

    let ingestion: IngestionResult | undefined;
    if (this.ingestionRunner) {
      ingestion = await this.ingestionRunner.ingest({
        documentId,
        documentVersionId: version.id,
        documentFileId: fileRecord.id,
        buffer: input.file.buffer,
        mimeType: input.file.mimetype,
        originalFilename: input.file.originalname,
        languageHint: doc.language,
        autoPublish: input.autoPublish ?? false,
      });
    }

    const latestVer = (await this.db.getDocumentVersionById(version.id)) ?? version;
    return {
      version: latestVer,
      file: fileRecord,
      ...(ingestion ? { ingestion } : {}),
    };
  }

  async updateDocumentMetadata(
    documentId: string,
    patch: Partial<
      Pick<
        Document,
        | 'title'
        | 'categoryId'
        | 'referenceNumber'
        | 'issuingAuthority'
        | 'language'
        | 'defaultAccessPolicy'
        | 'isPlatformWide'
      >
    >,
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<Document> {
    const existing = await this.db.getDocumentById(documentId);
    if (!existing) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const updated = await this.db.updateDocument(documentId, patch);
    if (!updated) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    await this.db.createAuditLog({
      actorUserId,
      action: 'document.update',
      resourceType: 'document',
      resourceId: documentId,
      details: { patch },
      ipAddress,
    });

    return updated;
  }

  async setDocumentStatus(
    documentId: string,
    status: DocumentStatus,
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<Document> {
    const existing = await this.db.getDocumentById(documentId);
    if (!existing) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const updated = await this.db.updateDocument(documentId, {
      status,
      ...(status === 'published' ? { publishedAt: new Date().toISOString() } : {}),
    });
    if (!updated) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    await this.db.createAuditLog({
      actorUserId,
      action: `document.${status}`,
      resourceType: 'document',
      resourceId: documentId,
      details: { previousStatus: existing.status, newStatus: status },
      ipAddress,
    });

    return updated;
  }

  async approveVersion(
    versionId: string,
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<DocumentVersion> {
    const ver = await this.db.getDocumentVersionById(versionId);
    if (!ver) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'Document version not found');
    }

    const updated = await this.db.updateDocumentVersion(versionId, {
      status: 'published',
      approvedBy: actorUserId,
      approvedAt: new Date().toISOString(),
    });
    if (!updated) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'Document version not found');
    }

    await this.db.updateDocument(ver.documentId, {
      status: 'published',
      publishedAt: new Date().toISOString(),
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'document_version.approve',
      resourceType: 'document_version',
      resourceId: versionId,
      details: { documentId: ver.documentId, versionNumber: ver.versionNumber },
      ipAddress,
    });

    return updated;
  }

  async reprocessDocumentVersion(
    documentId: string,
    versionId?: string,
    actorUserId: string | null = null,
  ): Promise<IngestionResult> {
    if (!this.ingestionRunner) {
      throw new AppError(503, 'INGESTION_UNAVAILABLE', 'Ingestion pipeline is not configured');
    }

    const doc = await this.db.getDocumentById(documentId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const versions = await this.db.listDocumentVersions(documentId);
    const targetVersion = versionId
      ? versions.find((v) => v.id === versionId)
      : versions[versions.length - 1];

    if (!targetVersion) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'Document version not found');
    }

    const files = await this.db.listDocumentFilesByVersion(targetVersion.id);
    const targetFile = files[files.length - 1];
    if (!targetFile) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Original document file not found');
    }

    const buffer = await this.readStoredFile(targetFile.storageKey);
    const result = await this.ingestionRunner.ingest({
      documentId: doc.id,
      documentVersionId: targetVersion.id,
      documentFileId: targetFile.id,
      buffer,
      mimeType: targetFile.mimeType,
      originalFilename: targetFile.originalFilename,
      languageHint: doc.language,
      autoPublish: doc.status === 'published',
    });

    await this.db.createAuditLog({
      actorUserId,
      action: 'document.reprocess',
      resourceType: 'document',
      resourceId: doc.id,
      details: { versionId: targetVersion.id, jobId: result.job.id },
      ipAddress: null,
    });

    return result;
  }

  async retryProcessingJob(
    jobId: string,
    actorUserId: string | null = null,
  ): Promise<IngestionResult> {
    const job = await this.db.getProcessingJobById(jobId);
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', 'Processing job not found');
    }
    return this.reprocessDocumentVersion(job.documentId, job.documentVersionId, actorUserId);
  }

  async listProcessingJobs(documentId?: string): Promise<DocumentProcessingJob[]> {
    return this.db.listProcessingJobs(documentId);
  }

  async getLatestFileForDocument(documentId: string): Promise<{
    file: DocumentFile;
    buffer: Buffer;
  }> {
    const versions = await this.db.listDocumentVersions(documentId);
    const latestVersion = versions[versions.length - 1];
    if (!latestVersion) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'No version found for document');
    }
    const files = await this.db.listDocumentFilesByVersion(latestVersion.id);
    const file = files[files.length - 1];
    if (!file) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'No file found for document');
    }
    const buffer = await this.readStoredFile(file.storageKey);
    return { file, buffer };
  }
}
