import type {
  IEmbeddingProvider,
  IOCRProvider,
  LanguageCode,
  OCRPageResult,
  OCRResult,
} from '../types/domain.js';
import { detectLanguage } from './language.js';

// Shared bilingual concept buckets for deterministic cross-language embeddings
// so English and Malayalam queries about the same regulatory concept align in vector space.
const CROSS_LANGUAGE_CONCEPTS: ReadonlyArray<readonly string[]> = [
  ['setback', 'yard', 'open space', 'front', 'rear', 'side', 'അകലം', 'സെറ്റ്ബാക്ക്', 'മുൻവശം', 'പിൻവശം', 'വശം'],
  ['height', 'elevation', 'tall', 'storey', 'floor', 'ഉയരം', 'നില', 'നിലകൾ'],
  ['road', 'width', 'street', 'access', 'lane', 'റോഡ്', 'വീതി', 'വഴി'],
  ['far', 'floor area ratio', 'coverage', 'plinth', 'built-up', 'എഫ്.എ.ആർ', 'വിസ്തീർണ്ണം', 'കവറേജ്'],
  ['kpbr', 'kerala panchayat building rules', 'building rules', 'കെ.പി.ബി.ആർ', 'കേരള പഞ്ചായത്ത്', 'കെട്ടിട നിർമ്മാണ ചട്ടം'],
  ['rule', 'section', 'clause', 'provision', 'chapter', 'schedule', 'ചട്ടം', 'വകുപ്പ്', 'അദ്ധ്യായം', 'പട്ടിക'],
  ['amendment', 'modified', 'substituted', 'inserted', 'deleted', 'omitted', 'ഭേദഗതി', 'മാറ്റം', 'തിരുത്തൽ'],
  ['special order', 'government order', 'go', 'exemption', 'relaxation', 'പ്രത്യേക ഉത്തരവ്', 'ഉത്തരവ്', 'ഇളവ്'],
  ['residential', 'dwelling', 'house', 'apartment', 'താമസ', 'വീട്', 'ഭവന'],
  ['commercial', 'shop', 'business', 'mercantile', 'വാണിജ്യ', 'കട'],
  ['parking', 'vehicle', 'garage', 'driveway', 'പാർക്കിംഗ്', 'വാഹന'],
  ['permit', 'approval', 'license', 'sanction', 'occupancy', 'അനുമതി', 'പെർമിറ്റ്', 'അംഗീകാരം'],
  ['metre', 'meter', 'meters', 'metres', 'sq.m', 'square', 'മീറ്റർ', 'ചതുരശ്ര'],
  ['effective', 'date', 'applicable', 'valid', 'supersede', 'പ്രാബല്യം', 'തീയതി', 'ബാധകം'],
  ['table', 'schedule', 'limit', 'minimum', 'maximum', 'പട്ടിക', 'പരിധി', 'കുറഞ്ഞത്', 'കൂടിയത്'],
];

function fnv1aHash(str: string, seed = 2166136261): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  if (sumSq === 0) return vec;
  const norm = Math.sqrt(sumSq);
  return vec.map((v) => v / norm);
}

/**
 * Deterministic local embedding provider for offline/test environments.
 * Maps cross-language English/Malayalam regulatory concepts into shared semantic
 * dimensions alongside hashed token and character n-gram features.
 */
export class DeterministicLocalEmbeddingProvider implements IEmbeddingProvider {
  public readonly modelName: string;
  public readonly dimensions: number;

  constructor(modelName = 'local-deterministic-384', dimensions = 384) {
    this.modelName = modelName;
    this.dimensions = dimensions;
  }

  public async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embedSingle(text));
  }

  private embedSingle(text: string): number[] {
    const vec = new Array<number>(this.dimensions).fill(0);
    const normalized = text.toLowerCase().normalize('NFC');

    // 1. Cross-language concept projection (first 64 dimensions reserved for concepts)
    const conceptSpace = Math.min(64, this.dimensions);
    for (let cIdx = 0; cIdx < CROSS_LANGUAGE_CONCEPTS.length; cIdx++) {
      const terms = CROSS_LANGUAGE_CONCEPTS[cIdx];
      let hits = 0;
      for (const term of terms) {
        if (normalized.includes(term)) {
          hits += 1;
        }
      }
      if (hits > 0) {
        const weight = Math.min(3.0, 1.5 + Math.log1p(hits));
        const dimA = cIdx % conceptSpace;
        const dimB = (cIdx * 7 + 13) % conceptSpace;
        vec[dimA] += weight;
        vec[dimB] += weight * 0.7;
      }
    }

    // 2. Token & number hashing into remaining dimensions
    const hashStart = conceptSpace;
    const hashSpace = Math.max(1, this.dimensions - hashStart);
    const tokens = normalized
      .split(/[\s,.;:!?()[\]{}"'\/\\|]+/)
      .filter((t) => t.length >= 2);

    for (const token of tokens) {
      const h1 = fnv1aHash(token, 2166136261);
      const h2 = fnv1aHash(token, 16777619);
      const idx1 = hashStart + (h1 % hashSpace);
      const idx2 = hashStart + (h2 % hashSpace);
      const sign = (h1 & 1) === 0 ? 1 : -1;
      // Boost numeric/section identifiers
      const boost = /^\d+(\.\d+)?$/.test(token) ? 1.8 : 1.0;
      vec[idx1] += boost;
      vec[idx2] += 0.5 * sign * boost;
    }

    // 3. Character 3-grams for morphological/Malayalam suffix resilience
    const compact = normalized.replace(/\s+/g, ' ').trim();
    for (let i = 0; i <= compact.length - 3; i++) {
      const trigram = compact.slice(i, i + 3);
      const h = fnv1aHash(trigram, 0x811c9dc5);
      const idx = hashStart + (h % hashSpace);
      vec[idx] += 0.25;
    }

    return l2Normalize(vec);
  }
}

export interface OpenAICompatibleConfig {
  baseUrl: string;
  apiKey: string;
  modelName: string;
  dimensions?: number;
}

/**
 * OpenAI-compatible embedding provider (works with OpenAI, Azure OpenAI, vLLM, Ollama, etc.).
 */
export class OpenAICompatibleEmbeddingProvider implements IEmbeddingProvider {
  public readonly modelName: string;
  public readonly dimensions: number;
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.modelName = config.modelName;
    this.dimensions = config.dimensions ?? 1536;
  }

  public async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const batchSize = 50;
    const allEmbeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const response = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelName,
          input: batch,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Embedding API error (${response.status}): ${errText}`);
      }

      const payload = (await response.json()) as {
        data: Array<{ index: number; embedding: number[] }>;
      };
      const sorted = payload.data
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding);
      allEmbeddings.push(...sorted);
    }

    return allEmbeddings;
  }
}

/**
 * Deterministic local/mock OCR provider for offline testing and plain-text/mocked scanned documents.
 */
export class LocalMockOCRProvider implements IOCRProvider {
  public readonly name = 'local-mock-ocr';

  public async extractTextFromBuffer(
    buffer: Buffer,
    mimeType: string,
    languageHint?: LanguageCode
  ): Promise<OCRResult> {
    const raw = buffer.toString('utf8');
    // Filter out non-printable binary bytes when a binary buffer is passed without real OCR
    const printable = raw.replace(/[^\x09\x0A\x0D\x20-\x7E\u0D00-\u0D7F]/g, ' ').trim();
    const pageTexts = printable.split(/\f|---\s*Page\s*\d+\s*---/i).map((p) => p.trim()).filter(Boolean);

    const pages: OCRPageResult[] =
      pageTexts.length > 0
        ? pageTexts.map((text, idx) => ({
            pageNumber: idx + 1,
            text,
            confidence: mimeType.startsWith('image/') ? 0.85 : 0.92,
            language: languageHint ?? detectLanguage(text),
          }))
        : [
            {
              pageNumber: 1,
              text: '',
              confidence: 0.25,
              language: languageHint ?? 'en',
            },
          ];

    const averageConfidence =
      pages.reduce((acc, p) => acc + p.confidence, 0) / pages.length;

    return {
      engine: this.name,
      pages,
      averageConfidence,
    };
  }
}

/**
 * OpenAI-compatible Vision OCR provider for scanned PDFs/images.
 */
export class OpenAICompatibleOCRProvider implements IOCRProvider {
  public readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly modelName: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.modelName = config.modelName;
    this.name = `openai-vision-ocr:${config.modelName}`;
  }

  public async extractTextFromBuffer(
    buffer: Buffer,
    mimeType: string,
    languageHint?: LanguageCode
  ): Promise<OCRResult> {
    const base64 = buffer.toString('base64');
    const dataUrl = `data:${mimeType};base64,${base64}`;
    const langInstruction =
      languageHint === 'ml'
        ? 'The document is in Malayalam.'
        : languageHint === 'mixed'
          ? 'The document contains both English and Malayalam.'
          : 'Preserve all English and Malayalam text, tables, section numbers, and units verbatim.';

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        messages: [
          {
            role: 'system',
            content: `You are a precise legal document OCR engine. Extract all text and tables verbatim. ${langInstruction}`,
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Extract all text and tables from this page.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
        temperature: 0,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OCR API error (${response.status}): ${errText}`);
    }

    const payload = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const text = payload.choices[0]?.message?.content?.trim() ?? '';

    return {
      engine: this.name,
      pages: [
        {
          pageNumber: 1,
          text,
          confidence: text.length > 0 ? 0.9 : 0.2,
          language: languageHint ?? detectLanguage(text),
        },
      ],
      averageConfidence: text.length > 0 ? 0.9 : 0.2,
    };
  }
}

/**
 * Anthropic Claude Vision OCR provider using /v1/messages.
 */
export class AnthropicOCRProvider implements IOCRProvider {
  public readonly name: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly modelName: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.modelName = config.modelName;
    this.name = `anthropic-vision-ocr:${config.modelName}`;
  }

  public async extractTextFromBuffer(
    buffer: Buffer,
    mimeType: string,
    languageHint?: LanguageCode
  ): Promise<OCRResult> {
    const base64 = buffer.toString('base64');
    const isPdf = mimeType.toLowerCase().includes('pdf');
    const mediaBlock = isPdf
      ? {
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: base64 },
        }
      : {
          type: 'image',
          source: { type: 'base64', media_type: mimeType || 'image/png', data: base64 },
        };

    const langInstruction =
      languageHint === 'ml'
        ? 'The document is in Malayalam.'
        : languageHint === 'mixed'
          ? 'The document contains both English and Malayalam.'
          : 'Preserve all English and Malayalam text, tables, section numbers, and units verbatim.';

    const response = await fetch(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.modelName,
        max_tokens: 4096,
        temperature: 0,
        system: `You are a precise legal document OCR engine. Extract all text and tables verbatim. ${langInstruction}`,
        messages: [
          {
            role: 'user',
            content: [
              mediaBlock,
              { type: 'text', text: 'Extract all text and tables from this document.' },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic OCR error (${response.status}): ${errText}`);
    }

    const payload = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text =
      payload.content
        ?.filter((b) => b.type === 'text' && typeof b.text === 'string')
        .map((b) => b.text!)
        .join('\n')
        .trim() ?? '';

    return {
      engine: this.name,
      pages: [
        {
          pageNumber: 1,
          text,
          confidence: text.length > 0 ? 0.9 : 0.2,
          language: languageHint ?? detectLanguage(text),
        },
      ],
      averageConfidence: text.length > 0 ? 0.9 : 0.2,
    };
  }
}
