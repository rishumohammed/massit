import type {
  DocumentProcessingJob,
  IDatabaseAdapter,
  IEmbeddingProvider,
  IOCRProvider,
  IngestionInput,
  IngestionResult,
  ProcessingJobStatus,
} from '../types/domain.js';
import {
  buildStructureAwareChunks,
  extractTablesFromPages,
  extractTextFromBuffer,
} from './extractors.js';
import {
  DeterministicLocalEmbeddingProvider,
  LocalMockOCRProvider,
} from './providers.js';

export interface IngestionPipelineOptions {
  db: IDatabaseAdapter;
  ocrProvider?: IOCRProvider;
  embeddingProvider?: IEmbeddingProvider;
  minOcrConfidence?: number;
}

export class IngestionPipeline {
  private readonly db: IDatabaseAdapter;
  private readonly ocrProvider: IOCRProvider;
  private readonly embeddingProvider: IEmbeddingProvider;
  private readonly minOcrConfidence: number;

  constructor(options: IngestionPipelineOptions) {
    this.db = options.db;
    this.ocrProvider = options.ocrProvider ?? new LocalMockOCRProvider();
    this.embeddingProvider =
      options.embeddingProvider ?? new DeterministicLocalEmbeddingProvider();
    this.minOcrConfidence = options.minOcrConfidence ?? 0.6;
  }

  private async advanceJob(
    jobId: string,
    status: ProcessingJobStatus,
    progress: number,
    extra?: Partial<Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<DocumentProcessingJob> {
    const updated = await this.db.updateProcessingJob(jobId, {
      status,
      progress,
      ...extra,
    });
    if (!updated) {
      throw new Error(`Processing job ${jobId} disappeared during execution`);
    }
    return updated;
  }

  public async ingest(input: IngestionInput): Promise<IngestionResult> {
    const now = new Date().toISOString();

    let job = await this.db.createProcessingJob({
      documentId: input.documentId,
      documentVersionId: input.documentVersionId,
      documentFileId: input.documentFileId,
      status: 'uploaded',
      progress: 5,
      ocrEngine: null,
      ocrConfidence: null,
      qualityFlags: [],
      errorMessage: null,
      startedAt: now,
      completedAt: null,
    });

    await this.db.updateDocument(input.documentId, { status: 'processing' });
    await this.db.updateDocumentVersion(input.documentVersionId, {
      status: 'processing',
    });

    try {
      // 1. Queued
      job = await this.advanceJob(job.id, 'queued', 10);

      // 2. Text extraction (+ OCR if scanned/image)
      job = await this.advanceJob(job.id, 'text_extraction', 25);
      const extraction = await extractTextFromBuffer(
        input.buffer,
        input.mimeType,
        input.originalFilename,
        this.ocrProvider,
        input.languageHint
      );

      // 3. Observable OCR stage
      job = await this.advanceJob(job.id, 'ocr', 40, {
        ocrEngine: extraction.ocrEngine,
        ocrConfidence: extraction.averageConfidence,
      });

      // 4. Structure & table extraction
      job = await this.advanceJob(job.id, 'structure_table_extraction', 55);
      const draftTables = extractTablesFromPages(extraction.pages);

      // Clean up prior artifacts for this version on reprocess
      await this.db.deleteDocumentChunksByVersion(input.documentVersionId);
      await this.db.deleteDocumentTablesByVersion(input.documentVersionId);

      const persistedTables =
        draftTables.length > 0
          ? await this.db.insertDocumentTables(
              draftTables.map((t) => ({
                documentId: input.documentId,
                documentVersionId: input.documentVersionId,
                tableIndex: t.tableIndex,
                title: t.title,
                sectionRef: t.sectionRef,
                pageNumber: t.pageNumber,
                headers: t.headers,
                rows: t.rows,
                units: t.units,
                footnotes: t.footnotes,
                markdownRepresentation: t.markdownRepresentation,
              }))
            )
          : [];

      // 5. Structure-aware chunking
      job = await this.advanceJob(job.id, 'chunking', 70);
      const version = await this.db.getDocumentVersionById(input.documentVersionId);
      const chunkDrafts = buildStructureAwareChunks(
        extraction.pages,
        persistedTables,
        draftTables,
        {
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
          instrumentId: input.instrumentId ?? null,
          publicationDate: version?.publicationDate ?? null,
          effectiveFrom: version?.effectiveFrom ?? null,
          effectiveTo: version?.effectiveTo ?? null,
          ocrConfidence: extraction.averageConfidence,
        }
      );

      if (chunkDrafts.length === 0) {
        throw new Error('No extractable text or table content found in document');
      }

      const persistedChunks = await this.db.insertDocumentChunks(chunkDrafts);

      // 6. Embedding generation
      job = await this.advanceJob(job.id, 'embedding', 85);
      const vectors = await this.embeddingProvider.embed(
        persistedChunks.map((c) => c.content)
      );

      const embeddings = await this.db.insertDocumentEmbeddings(
        persistedChunks.map((chunk, idx) => ({
          chunkId: chunk.id,
          modelName: this.embeddingProvider.modelName,
          dimensions: this.embeddingProvider.dimensions,
          embedding: vectors[idx] ?? [],
        }))
      );

      // 7. Quality checks
      const qualityFlags: string[] = [];
      if (extraction.usedOcr && extraction.averageConfidence < this.minOcrConfidence) {
        qualityFlags.push('low_ocr_confidence');
      }
      if (persistedChunks.some((c) => c.content.trim().length < 15)) {
        qualityFlags.push('short_chunks_detected');
      }

      job = await this.advanceJob(job.id, 'quality_checks', 95, {
        qualityFlags,
      });

      // 8. Publish or await review
      const shouldPublish =
        input.autoPublish !== false && !qualityFlags.includes('low_ocr_confidence');
      const completedAt = new Date().toISOString();

      job = await this.advanceJob(job.id, 'published', 100, {
        completedAt,
      });

      if (shouldPublish) {
        await this.db.updateDocument(input.documentId, {
          status: 'published',
          publishedAt: completedAt,
        });
        await this.db.updateDocumentVersion(input.documentVersionId, {
          status: 'published',
        });
      } else {
        await this.db.updateDocument(input.documentId, {
          status: 'pending_review',
        });
        await this.db.updateDocumentVersion(input.documentVersionId, {
          status: 'pending_review',
        });
      }

      await this.db.createAuditLog({
        actorUserId: null,
        action: 'document.ingested',
        resourceType: 'document_version',
        resourceId: input.documentVersionId,
        details: {
          jobId: job.id,
          chunksCreated: persistedChunks.length,
          tablesExtracted: persistedTables.length,
          embeddingsCreated: embeddings.length,
          qualityFlags,
          published: shouldPublish,
        },
        ipAddress: null,
      });

      return {
        job,
        chunksCreated: persistedChunks.length,
        tablesExtracted: persistedTables.length,
        embeddingsCreated: embeddings.length,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      const completedAt = new Date().toISOString();
      await this.advanceJob(job.id, 'failed', 100, {
        errorMessage: errMsg,
        completedAt,
      });
      await this.db.updateDocument(input.documentId, { status: 'failed' });
      await this.db.updateDocumentVersion(input.documentVersionId, {
        status: 'failed',
      });
      throw error;
    }
  }
}
