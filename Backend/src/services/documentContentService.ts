import type {
  Document,
  DocumentChunk,
  DocumentTable,
  DocumentVersion,
  IDatabaseAdapter,
  LanguageCode,
} from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';

export interface DigitalIndexEntry {
  anchorId: string;
  level: 1 | 2 | 3;
  kind: 'chapter' | 'section' | 'table' | 'page';
  title: string;
  chapterRef: string | null;
  sectionRef: string | null;
  pageStart: number;
  pageEnd: number;
}

export interface DigitalTablePayload {
  id: string;
  tableIndex: number;
  title: string | null;
  sectionRef: string | null;
  pageNumber: number;
  headers: string[];
  rows: string[][];
  units: string | null;
  footnotes: string | null;
  markdownRepresentation: string;
}

export interface DigitalBlock {
  anchorId: string;
  order: number;
  type: 'prose' | 'table';
  chapterRef: string | null;
  sectionRef: string | null;
  subsectionRef: string | null;
  clauseRef: string | null;
  pageStart: number;
  pageEnd: number;
  language: LanguageCode;
  content: string;
  contentMalayalam: string | null;
  table: DigitalTablePayload | null;
}

export interface DigitalDocumentIndexResponse {
  document: Document;
  version: DocumentVersion | null;
  index: DigitalIndexEntry[];
}

export interface DigitalDocumentContentResponse {
  document: Document;
  version: DocumentVersion | null;
  versions: DocumentVersion[];
  index: DigitalIndexEntry[];
  blocks: DigitalBlock[];
  stats: {
    blockCount: number;
    tableCount: number;
    pageCount: number;
    wordCount: number;
  };
}

export interface DocumentSearchHit {
  documentId: string;
  documentTitle: string;
  categoryId: string | null;
  referenceNumber: string | null;
  language: LanguageCode;
  versionId: string | null;
  versionNumber: string | null;
  anchorId: string | null;
  matchKind: 'metadata' | 'prose' | 'table';
  chapterRef: string | null;
  sectionRef: string | null;
  pageNumber: number | null;
  snippet: string;
  score: number;
}

export function stripChunkOverlap(prevText: string, nextText: string): string {
  const prev = prevText.trimEnd();
  const next = nextText.trimStart();
  if (!prev || !next) return next;

  // Check exact suffix-prefix overlap up to 240 chars (OVERLAP_CHARS in extractors is 150)
  const maxOverlap = Math.min(240, prev.length, next.length);
  for (let len = maxOverlap; len >= 16; len--) {
    const prefix = next.slice(0, len);
    if (prev.endsWith(prefix)) {
      const remainder = next.slice(len).trimStart();
      return remainder;
    }
  }
  return next;
}

function joinCleanProse(prev: string, remainder: string): string {
  if (!remainder) return prev;
  if (!prev) return remainder;
  const startsAsBlock =
    /^(?:\(\d+\)|\([a-z]+\)|CHAPTER|Chapter|Section|Rule|Clause|Schedule|Appendix|Table|Note\b|[-•*]|\d+\.)/.test(
      remainder,
    );
  return startsAsBlock ? `${prev}\n${remainder}` : `${prev} ${remainder}`;
}

function buildSnippet(text: string, query: string, maxLen = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const lower = clean.toLowerCase();
  const qLower = query.trim().toLowerCase();
  let idx = lower.indexOf(qLower);
  if (idx === -1) {
    const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
    for (const tok of tokens) {
      idx = lower.indexOf(tok);
      if (idx !== -1) break;
    }
  }
  if (idx === -1) {
    return `${clean.slice(0, maxLen - 1)}…`;
  }
  const start = Math.max(0, idx - Math.floor(maxLen * 0.35));
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

function buildTableSearchText(table: DigitalTablePayload): string {
  const parts: string[] = [];
  if (table.title) parts.push(table.title);
  if (table.sectionRef) parts.push(table.sectionRef);
  if (table.headers.length > 0) parts.push(table.headers.join(' | '));
  for (const row of table.rows) {
    parts.push(row.join(' | '));
  }
  if (table.units) parts.push(`Units: ${table.units}`);
  if (table.footnotes) parts.push(table.footnotes);
  return parts.join('\n');
}

export class DocumentContentService {
  constructor(private readonly db: IDatabaseAdapter) {}

  private async resolveVersion(
    documentId: string,
    versionId?: string,
  ): Promise<{ versions: DocumentVersion[]; version: DocumentVersion | null }> {
    const versions = await this.db.listDocumentVersions(documentId);
    if (versions.length === 0) {
      return { versions, version: null };
    }

    if (versionId) {
      const explicit = versions.find((v) => v.id === versionId);
      if (!explicit) {
        throw new AppError(404, 'VERSION_NOT_FOUND', 'Document version not found');
      }
      return { versions, version: explicit };
    }

    const published = versions.filter((v) => v.status === 'published');
    const selected =
      published.length > 0 ? published[published.length - 1] : versions[versions.length - 1];
    return { versions, version: selected ?? null };
  }

  private stitchProseAndTables(
    chunks: DocumentChunk[],
    tables: DocumentTable[],
  ): { blocks: DigitalBlock[]; index: DigitalIndexEntry[] } {
    const proseChunks = chunks
      .filter((c) => !c.isTable)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);

    // 1. Merge consecutive overlapping prose chunks within the same chapter & section
    const mergedProse: Array<{
      anchorId: string;
      chapterRef: string | null;
      sectionRef: string | null;
      subsectionRef: string | null;
      clauseRef: string | null;
      pageStart: number;
      pageEnd: number;
      language: LanguageCode;
      content: string;
      contentMalayalam: string | null;
    }> = [];

    for (const chunk of proseChunks) {
      const prev = mergedProse[mergedProse.length - 1];
      const sameSection =
        prev &&
        prev.chapterRef === chunk.chapterRef &&
        prev.sectionRef === chunk.sectionRef;

      if (sameSection) {
        const cleanContinuation = stripChunkOverlap(prev.content, chunk.content);
        prev.content = joinCleanProse(prev.content, cleanContinuation);
        if (chunk.contentMalayalam) {
          if (prev.contentMalayalam) {
            const cleanMl = stripChunkOverlap(prev.contentMalayalam, chunk.contentMalayalam);
            prev.contentMalayalam = joinCleanProse(prev.contentMalayalam, cleanMl);
          } else {
            prev.contentMalayalam = chunk.contentMalayalam;
          }
        }
        prev.pageEnd = Math.max(prev.pageEnd, chunk.pageEnd);
        if (prev.language !== chunk.language) {
          prev.language = 'mixed';
        }
      } else {
        mergedProse.push({
          anchorId: `blk-${chunk.id}`,
          chapterRef: chunk.chapterRef,
          sectionRef: chunk.sectionRef,
          subsectionRef: chunk.subsectionRef,
          clauseRef: chunk.clauseRef,
          pageStart: chunk.pageStart,
          pageEnd: chunk.pageEnd,
          language: chunk.language,
          content: chunk.content.trim(),
          contentMalayalam: chunk.contentMalayalam?.trim() ?? null,
        });
      }
    }

    // 2. Place structured tables inline near their matching section & page number
    const sortedTables = [...tables].sort((a, b) =>
      a.pageNumber !== b.pageNumber ? a.pageNumber - b.pageNumber : a.tableIndex - b.tableIndex,
    );

    const blocks: DigitalBlock[] = [];
    const insertedTableIds = new Set<string>();

    const toTableBlock = (t: DocumentTable, order: number): DigitalBlock => {
      const payload: DigitalTablePayload = {
        id: t.id,
        tableIndex: t.tableIndex,
        title: t.title,
        sectionRef: t.sectionRef,
        pageNumber: t.pageNumber,
        headers: t.headers,
        rows: t.rows,
        units: t.units,
        footnotes: t.footnotes,
        markdownRepresentation: t.markdownRepresentation,
      };
      return {
        anchorId: `tbl-${t.id}`,
        order,
        type: 'table',
        chapterRef: null,
        sectionRef: t.sectionRef,
        subsectionRef: null,
        clauseRef: null,
        pageStart: t.pageNumber,
        pageEnd: t.pageNumber,
        language: 'en',
        content: buildTableSearchText(payload),
        contentMalayalam: null,
        table: payload,
      };
    };

    for (let i = 0; i < mergedProse.length; i++) {
      const prose = mergedProse[i];
      blocks.push({
        anchorId: prose.anchorId,
        order: blocks.length,
        type: 'prose',
        chapterRef: prose.chapterRef,
        sectionRef: prose.sectionRef,
        subsectionRef: prose.subsectionRef,
        clauseRef: prose.clauseRef,
        pageStart: prose.pageStart,
        pageEnd: prose.pageEnd,
        language: prose.language,
        content: prose.content,
        contentMalayalam: prose.contentMalayalam,
        table: null,
      });

      const nextProse = mergedProse[i + 1];
      for (const tbl of sortedTables) {
        if (insertedTableIds.has(tbl.id)) continue;
        const matchesSection =
          tbl.sectionRef &&
          prose.sectionRef &&
          tbl.sectionRef === prose.sectionRef &&
          (!nextProse || nextProse.sectionRef !== tbl.sectionRef);
        const fitsBeforeNextPage =
          tbl.pageNumber >= prose.pageStart &&
          tbl.pageNumber <= prose.pageEnd &&
          (!nextProse || nextProse.pageStart > tbl.pageNumber);

        if (matchesSection || fitsBeforeNextPage) {
          insertedTableIds.add(tbl.id);
          blocks.push(toTableBlock(tbl, blocks.length));
        }
      }
    }

    // Append any remaining tables (e.g. table-only document or trailing appendix tables)
    for (const tbl of sortedTables) {
      if (!insertedTableIds.has(tbl.id)) {
        insertedTableIds.add(tbl.id);
        blocks.push(toTableBlock(tbl, blocks.length));
      }
    }

    // Normalize sequential order
    blocks.forEach((b, idx) => {
      b.order = idx;
    });

    // 3. Build hierarchical Table of Contents (Index)
    const index = this.buildIndexFromBlocks(blocks);

    return { blocks, index };
  }

  private buildIndexFromBlocks(blocks: DigitalBlock[]): DigitalIndexEntry[] {
    const index: DigitalIndexEntry[] = [];
    let lastChapter: string | null = null;
    let lastSection: string | null = null;

    for (const block of blocks) {
      if (block.chapterRef && block.chapterRef !== lastChapter) {
        lastChapter = block.chapterRef;
        lastSection = null;
        index.push({
          anchorId: block.anchorId,
          level: 1,
          kind: 'chapter',
          title: block.chapterRef,
          chapterRef: block.chapterRef,
          sectionRef: null,
          pageStart: block.pageStart,
          pageEnd: block.pageEnd,
        });
      }

      if (block.type === 'prose' && block.sectionRef && block.sectionRef !== lastSection) {
        lastSection = block.sectionRef;
        index.push({
          anchorId: block.anchorId,
          level: lastChapter ? 2 : 1,
          kind: 'section',
          title: block.sectionRef,
          chapterRef: block.chapterRef,
          sectionRef: block.sectionRef,
          pageStart: block.pageStart,
          pageEnd: block.pageEnd,
        });
      }

      if (block.type === 'table' && block.table) {
        index.push({
          anchorId: block.anchorId,
          level: lastSection ? 3 : lastChapter ? 2 : 1,
          kind: 'table',
          title: block.table.title ?? `Table ${block.table.tableIndex + 1}`,
          chapterRef: block.chapterRef,
          sectionRef: block.sectionRef,
          pageStart: block.pageStart,
          pageEnd: block.pageEnd,
        });
      }
    }

    // Fallback: if no chapters/sections/tables were detected, generate page anchors
    if (index.length === 0 && blocks.length > 0) {
      const seenPages = new Set<number>();
      for (const block of blocks) {
        if (!seenPages.has(block.pageStart)) {
          seenPages.add(block.pageStart);
          index.push({
            anchorId: block.anchorId,
            level: 1,
            kind: 'page',
            title: `Page ${block.pageStart}`,
            chapterRef: null,
            sectionRef: null,
            pageStart: block.pageStart,
            pageEnd: block.pageEnd,
          });
        }
      }
    }

    return index;
  }

  async getDocumentIndex(
    document: Document,
    versionId?: string,
  ): Promise<DigitalDocumentIndexResponse> {
    const { version } = await this.resolveVersion(document.id, versionId);
    if (!version) {
      return { document, version: null, index: [] };
    }
    const [chunks, tables] = await Promise.all([
      this.db.listDocumentChunksByVersion(version.id),
      this.db.listDocumentTablesByVersion(version.id),
    ]);
    const { index } = this.stitchProseAndTables(chunks, tables);
    return { document, version, index };
  }

  async getDigitalDocumentContent(
    document: Document,
    versionId?: string,
  ): Promise<DigitalDocumentContentResponse> {
    const { versions, version } = await this.resolveVersion(document.id, versionId);
    if (!version) {
      return {
        document,
        version: null,
        versions,
        index: [],
        blocks: [],
        stats: { blockCount: 0, tableCount: 0, pageCount: 0, wordCount: 0 },
      };
    }

    const [chunks, tables] = await Promise.all([
      this.db.listDocumentChunksByVersion(version.id),
      this.db.listDocumentTablesByVersion(version.id),
    ]);
    const { blocks, index } = this.stitchProseAndTables(chunks, tables);

    let maxPage = 0;
    let wordCount = 0;
    let tableCount = 0;
    for (const block of blocks) {
      if (block.pageEnd > maxPage) maxPage = block.pageEnd;
      if (block.type === 'table') tableCount++;
      wordCount += block.content.split(/\s+/).filter(Boolean).length;
    }

    return {
      document,
      version,
      versions,
      index,
      blocks,
      stats: {
        blockCount: blocks.length,
        tableCount,
        pageCount: maxPage,
        wordCount,
      },
    };
  }

  async searchAuthorizedDocuments(
    authorizedDocs: Document[],
    params: {
      query: string;
      categoryId?: string;
      language?: LanguageCode;
      limit?: number;
    },
  ): Promise<DocumentSearchHit[]> {
    const q = params.query.trim();
    if (!q) return [];
    const qLower = q.toLowerCase().normalize('NFC');
    const tokens = Array.from(
      new Set(
        qLower
          .split(/[\s,.;:!?()[\]{}"'/\\|]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2),
      ),
    );
    const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);

    const candidateDocs = authorizedDocs.filter((doc) => {
      if (params.categoryId && doc.categoryId !== params.categoryId) return false;
      if (params.language && doc.language !== params.language) return false;
      return true;
    });

    const hits: DocumentSearchHit[] = [];

    for (const doc of candidateDocs) {
      const { version } = await this.resolveVersion(doc.id);
      const titleHaystack = `${doc.title} ${doc.referenceNumber ?? ''} ${doc.issuingAuthority ?? ''}`
        .toLowerCase()
        .normalize('NFC');

      const titleExact = titleHaystack.includes(qLower);
      const titleTokenHits = tokens.filter((t) => titleHaystack.includes(t)).length;

      if (!version) {
        if (titleExact || titleTokenHits > 0) {
          hits.push({
            documentId: doc.id,
            documentTitle: doc.title,
            categoryId: doc.categoryId,
            referenceNumber: doc.referenceNumber,
            language: doc.language,
            versionId: null,
            versionNumber: null,
            anchorId: null,
            matchKind: 'metadata',
            chapterRef: null,
            sectionRef: null,
            pageNumber: null,
            snippet: doc.referenceNumber
              ? `${doc.title} (${doc.referenceNumber})`
              : doc.title,
            score: titleExact ? 1.5 : titleTokenHits / Math.max(1, tokens.length),
          });
        }
        continue;
      }

      const [chunks, tables] = await Promise.all([
        this.db.listDocumentChunksByVersion(version.id),
        this.db.listDocumentTablesByVersion(version.id),
      ]);
      const { blocks } = this.stitchProseAndTables(chunks, tables);

      let docContentHits = 0;
      for (const block of blocks) {
        const haystack = `${block.chapterRef ?? ''} ${block.sectionRef ?? ''} ${block.content} ${block.contentMalayalam ?? ''}`
          .toLowerCase()
          .normalize('NFC');

        const exactPhrase = haystack.includes(qLower);
        const tokenMatches = tokens.filter((t) => haystack.includes(t)).length;
        if (!exactPhrase && tokenMatches === 0) continue;

        // Require all tokens if query has <= 3 tokens and no exact phrase, or at least half
        if (!exactPhrase && tokens.length > 1 && tokenMatches < Math.ceil(tokens.length * 0.5)) {
          continue;
        }

        let score = tokens.length > 0 ? tokenMatches / tokens.length : 0.5;
        if (exactPhrase) score += 0.8;
        if ((block.sectionRef ?? '').toLowerCase().includes(qLower)) score += 0.5;
        if ((block.chapterRef ?? '').toLowerCase().includes(qLower)) score += 0.3;
        if (titleExact) score += 0.15;

        docContentHits++;
        hits.push({
          documentId: doc.id,
          documentTitle: doc.title,
          categoryId: doc.categoryId,
          referenceNumber: doc.referenceNumber,
          language: doc.language,
          versionId: version.id,
          versionNumber: version.versionNumber,
          anchorId: block.anchorId,
          matchKind: block.type === 'table' ? 'table' : 'prose',
          chapterRef: block.chapterRef,
          sectionRef: block.sectionRef,
          pageNumber: block.pageStart,
          snippet: buildSnippet(block.content, q),
          score,
        });
      }

      if (docContentHits === 0 && (titleExact || titleTokenHits > 0)) {
        hits.push({
          documentId: doc.id,
          documentTitle: doc.title,
          categoryId: doc.categoryId,
          referenceNumber: doc.referenceNumber,
          language: doc.language,
          versionId: version.id,
          versionNumber: version.versionNumber,
          anchorId: blocks[0]?.anchorId ?? null,
          matchKind: 'metadata',
          chapterRef: null,
          sectionRef: null,
          pageNumber: blocks[0]?.pageStart ?? null,
          snippet: doc.referenceNumber
            ? `${doc.title} (${doc.referenceNumber})`
            : doc.title,
          score: titleExact ? 1.2 : (titleTokenHits / Math.max(1, tokens.length)) * 0.8,
        });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }
}

