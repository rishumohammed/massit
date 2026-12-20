import type {
  IDatabaseAdapter,
  IEmbeddingProvider,
  RetrievalQuery,
  RetrievalResult,
  RetrievedChunk,
} from '../types/domain.js';
import { DeterministicLocalEmbeddingProvider } from '../ingestion/providers.js';
import { expandCrossLanguageQuery } from './crossLanguage.js';

export interface HybridRetrieverOptions {
  db: IDatabaseAdapter;
  embeddingProvider?: IEmbeddingProvider;
}

export function isDateApplicable(
  effectiveFrom: string | null,
  effectiveTo: string | null,
  asOfDate?: string
): boolean {
  if (!asOfDate) return true;
  if (effectiveFrom && asOfDate < effectiveFrom) {
    return false;
  }
  if (effectiveTo && asOfDate > effectiveTo) {
    return false;
  }
  return true;
}

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'a', 'an', 'and', 'or', 'but', 'if', 'of', 'at', 'by', 'for',
  'with', 'about', 'against', 'between', 'into', 'through', 'during',
  'before', 'after', 'above', 'below', 'to', 'from', 'up', 'down',
  'in', 'out', 'on', 'off', 'over', 'under', 'what', 'which', 'who',
  'whom', 'this', 'that', 'these', 'those', 'am', 'have', 'has', 'had',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'shall', 'should',
  'may', 'might', 'must', 'how', 'when', 'where', 'why', 'maximum', 'minimum',
  'limit', 'ratio', 'value', 'table', 'applicable', 'current', 'currently',
]);

function tokenizeForBM25(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFC')
    .split(/[\s,.;:!?()[\]{}"'\/\\|]+/)
    .filter((t) => t.length >= 2);
}

function computeKeywordEvidence(
  chunk: RetrievedChunk,
  originalQuery: string,
  bilingualTerms: string[]
): { boost: number; hasStrongOverlap: boolean } {
  const originalMeaningful = Array.from(
    new Set(
      tokenizeForBM25(originalQuery).filter((t) => !STOPWORDS.has(t))
    )
  );
  const bilingualMeaningful = Array.from(
    new Set(
      bilingualTerms
        .flatMap((term) => tokenizeForBM25(term))
        .filter((t) => !STOPWORDS.has(t))
    )
  );

  const contentLower = chunk.chunk.content.toLowerCase().normalize('NFC');
  const sectionLower = (chunk.chunk.sectionRef ?? '').toLowerCase();
  const titleLower = chunk.documentTitle.toLowerCase();
  const searchable = `${contentLower} ${sectionLower} ${titleLower}`;

  let origHits = 0;
  for (const token of originalMeaningful) {
    if (searchable.includes(token)) {
      origHits += 1;
    }
  }

  let bilingualHits = 0;
  for (const token of bilingualMeaningful) {
    if (searchable.includes(token)) {
      bilingualHits += 1;
    }
  }

  const totalHits = origHits + bilingualHits;
  const origRatio =
    originalMeaningful.length > 0 ? origHits / originalMeaningful.length : 0;

  // Require either meaningful overlap with original query terms OR bilingual glossary terms
  const hasStrongOverlap =
    origRatio >= 0.2 ||
    origHits >= 2 ||
    (bilingualMeaningful.length > 0 && bilingualHits >= 1);

  const denominator = Math.max(4, originalMeaningful.length);
  let boost = (origHits + bilingualHits * 0.85) / denominator;

  // Boost exact section/rule/clause numbers from original query
  const refMatches = originalQuery.match(/\b(?:rule|section|clause|table|schedule)\s*\d+[a-z0-9.\-]*/gi) ?? [];
  for (const ref of refMatches) {
    const normalizedRef = ref.toLowerCase().replace(/\s+/g, ' ');
    if (
      sectionLower.includes(normalizedRef) ||
      contentLower.includes(normalizedRef)
    ) {
      boost += 0.45;
    }
  }

  // Boost standalone numbers (e.g., "24", "3.0") that appear in sectionRef or content
  const numMatches = originalQuery.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  for (const num of numMatches) {
    if (sectionLower.includes(num)) {
      boost += 0.3;
    } else if (contentLower.includes(num)) {
      boost += 0.12;
    }
  }

  // Slight boost for amendments/special orders when date-filtered or explicitly relevant
  if (
    totalHits > 0 &&
    (chunk.instrumentType === 'amendment' ||
      chunk.instrumentType === 'special_order')
  ) {
    boost += 0.05;
  }

  return { boost, hasStrongOverlap };
}

export class HybridRetriever {
  private readonly db: IDatabaseAdapter;
  private readonly embeddingProvider: IEmbeddingProvider;

  constructor(options: HybridRetrieverOptions) {
    this.db = options.db;
    this.embeddingProvider =
      options.embeddingProvider ?? new DeterministicLocalEmbeddingProvider();
  }

  public async retrieve(query: RetrievalQuery): Promise<RetrievalResult> {
    const topK = query.topK ?? 8;
    const expanded = expandCrossLanguageQuery(
      query.queryText,
      query.queryLanguage
    );
    const asOfDate = query.asOfDate ?? expanded.extractedAsOfDate;

    // 1. Mandatory pre-retrieval permission filtering
    const authorizedDocumentIds = await this.db.getAuthorizedDocumentIds(
      query.userId
    );
    if (authorizedDocumentIds.length === 0) {
      return {
        chunks: [],
        authorizedDocumentIds: [],
        appliedAsOfDate: asOfDate ?? null,
      };
    }

    const authorizedSet = new Set(authorizedDocumentIds);

    // 2. Generate query embedding for semantic search
    const [queryEmbedding] = await this.embeddingProvider.embed([
      expanded.normalizedQuery,
    ]);

    // 3. Hybrid search in DB adapter over authorized documents only
    const candidates = await this.db.searchChunks({
      authorizedDocumentIds,
      queryEmbedding,
      queryText: expanded.normalizedQuery,
      asOfDate,
      topK: topK * 3,
    });

    // 4. Defense-in-depth permission + date applicability filter + reranking
    const deduped = new Map<string, RetrievedChunk>();
    for (const candidate of candidates) {
      if (!authorizedSet.has(candidate.chunk.documentId)) {
        continue;
      }
      if (
        !isDateApplicable(
          candidate.effectiveFrom,
          candidate.effectiveTo,
          asOfDate
        )
      ) {
        continue;
      }

      const { boost: kwBoost, hasStrongOverlap } = computeKeywordEvidence(
        candidate,
        query.queryText,
        expanded.bilingualTerms
      );
      const rawCombined = candidate.score * 0.65 + kwBoost * 0.55;
      const combinedScore = hasStrongOverlap ? rawCombined : rawCombined * 0.25;

      const existing = deduped.get(candidate.chunk.id);
      if (!existing || combinedScore > existing.score) {
        deduped.set(candidate.chunk.id, {
          ...candidate,
          score: Number(combinedScore.toFixed(4)),
          matchType:
            candidate.score > 0 && kwBoost > 0 ? 'hybrid' : candidate.matchType,
        });
      }
    }

    const ranked = Array.from(deduped.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return {
      chunks: ranked,
      authorizedDocumentIds,
      appliedAsOfDate: asOfDate ?? null,
    };
  }
}
