import pdfParse from 'pdf-parse';
import type {
  DocumentChunk,
  DocumentTable,
  IOCRProvider,
  LanguageCode,
} from '../types/domain.js';
import { detectLanguage, estimateTokenCount } from './language.js';

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  confidence: number;
  language: LanguageCode;
}

export interface TextExtractionOutput {
  pages: ExtractedPage[];
  usedOcr: boolean;
  ocrEngine: string | null;
  averageConfidence: number;
}

export interface ExtractedTableDraft {
  tableIndex: number;
  title: string | null;
  sectionRef: string | null;
  pageNumber: number;
  headers: string[];
  rows: string[][];
  units: string | null;
  footnotes: string | null;
  markdownRepresentation: string;
  rawLines: Set<string>;
}

export interface ChunkContext {
  documentId: string;
  documentVersionId: string;
  instrumentId: string | null;
  publicationDate: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  ocrConfidence: number;
}

const PAGE_MARKER_REGEX = /^(?:---\s*Page\s*(\d+)\s*---|===\s*Page\s*(\d+)\s*===|\[Page\s*(\d+)\])$/i;
const CHAPTER_REGEX = /^(?:CHAPTER|Chapter|അദ്ധ്യായം)\s+([IVXLC0-9]+(?:\s*[:.\-–]\s*[^\n]+)?)/;
const SECTION_REGEX = /^(?:(?:Section|Rule|Clause|Schedule|Appendix|ചട്ടം|വകുപ്പ്)\s+[0-9A-Za-z.\-()]+(?:\s*[:.\-–]\s*[^\n]+)?|\d+(?:\.\d+)*\.\s+[A-Z\u0D00-\u0D7F][^\n]{2,90})/;
const SUBSECTION_REGEX = /^\((\d+|[a-z]+)\)\s+/;

function splitTextByPageMarkers(
  rawText: string,
  languageHint?: LanguageCode
): ExtractedPage[] {
  // First check form-feed separation
  if (rawText.includes('\f')) {
    const parts = rawText
      .split('\f')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    if (parts.length > 0) {
      return parts.map((text, idx) => ({
        pageNumber: idx + 1,
        text,
        confidence: 1.0,
        language: languageHint ?? detectLanguage(text),
      }));
    }
  }

  // Check explicit "--- Page N ---" / "[Page N]" markers
  const lines = rawText.split(/\r?\n/);
  const pages: ExtractedPage[] = [];
  let currentPageNum = 1;
  let currentLines: string[] = [];
  let foundExplicitMarker = false;

  for (const line of lines) {
    const match = line.trim().match(PAGE_MARKER_REGEX);
    if (match) {
      foundExplicitMarker = true;
      const numStr = match[1] ?? match[2] ?? match[3];
      const nextPageNum = numStr ? parseInt(numStr, 10) : currentPageNum + 1;
      const body = currentLines.join('\n').trim();
      if (body.length > 0) {
        pages.push({
          pageNumber: currentPageNum,
          text: body,
          confidence: 1.0,
          language: languageHint ?? detectLanguage(body),
        });
      }
      currentPageNum = nextPageNum;
      currentLines = [];
    } else {
      currentLines.push(line);
    }
  }

  const trailing = currentLines.join('\n').trim();
  if (trailing.length > 0) {
    pages.push({
      pageNumber: foundExplicitMarker ? currentPageNum : 1,
      text: trailing,
      confidence: 1.0,
      language: languageHint ?? detectLanguage(trailing),
    });
  }

  return pages.length > 0
    ? pages
    : [
        {
          pageNumber: 1,
          text: rawText.trim(),
          confidence: 1.0,
          language: languageHint ?? detectLanguage(rawText),
        },
      ];
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  mimeType: string,
  originalFilename: string,
  ocrProvider: IOCRProvider,
  languageHint?: LanguageCode
): Promise<TextExtractionOutput> {
  const lowerName = originalFilename.toLowerCase();
  const isPdf = mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
  const isImage = mimeType.startsWith('image/');

  if (isImage) {
    const ocr = await ocrProvider.extractTextFromBuffer(buffer, mimeType, languageHint);
    return {
      pages: ocr.pages,
      usedOcr: true,
      ocrEngine: ocr.engine,
      averageConfidence: ocr.averageConfidence,
    };
  }

  if (isPdf) {
    try {
      const pageTexts: string[] = [];
      const options = {
        pagerender: async (pageData: {
          getTextContent: () => Promise<{
            items: Array<{ str?: string; transform?: number[] }>;
          }>;
        }) => {
          const textContent = await pageData.getTextContent();
          let lastY: number | undefined;
          let text = '';
          for (const item of textContent.items) {
            const str = item.str ?? '';
            const y = item.transform?.[5];
            if (lastY === undefined || y === undefined || y === lastY) {
              text += str;
            } else {
              text += '\n' + str;
            }
            if (y !== undefined) {
              lastY = y;
            }
          }
          pageTexts.push(text.trim());
          return text;
        },
      };

      let parsed;
      try {
        parsed = await pdfParse(buffer, options);
      } catch {
        // pdf-parse/pdf.js can fail on first-time initialization in a fresh process; retry once
        pageTexts.length = 0;
        parsed = await pdfParse(buffer, options);
      }

      const nonEmptyPages = pageTexts
        .map((text, idx) => ({ pageNumber: idx + 1, text }))
        .filter((p) => p.text.length > 0);

      if (nonEmptyPages.length > 0 && nonEmptyPages.some((p) => p.text.length >= 10)) {
        const pages: ExtractedPage[] = nonEmptyPages.map((p) => ({
          pageNumber: p.pageNumber,
          text: p.text,
          confidence: 1.0,
          language: languageHint ?? detectLanguage(p.text),
        }));
        return {
          pages,
          usedOcr: false,
          ocrEngine: null,
          averageConfidence: 1.0,
        };
      }

      const rawText = (parsed.text ?? '').trim();
      if (rawText.length >= 20) {
        const pages = splitTextByPageMarkers(rawText, languageHint);
        return {
          pages,
          usedOcr: false,
          ocrEngine: null,
          averageConfidence: 1.0,
        };
      }
    } catch {
      // Fall through to OCR if PDF parsing fails (e.g. scanned/corrupt or mock PDF)
    }

    const ocr = await ocrProvider.extractTextFromBuffer(buffer, mimeType, languageHint);
    return {
      pages: ocr.pages,
      usedOcr: true,
      ocrEngine: ocr.engine,
      averageConfidence: ocr.averageConfidence,
    };
  }

  // Plain text, Markdown, CSV, JSON, etc.
  const decoded = buffer.toString('utf8');
  const pages = splitTextByPageMarkers(decoded, languageHint);
  return {
    pages,
    usedOcr: false,
    ocrEngine: null,
    averageConfidence: 1.0,
  };
}

function parsePipeRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparatorRow(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = parsePipeRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function detectUnits(text: string): string | null {
  const match = text.match(/\((?:in\s+)?(metres?|meters?|m|cm|mm|sq\.?\s*m|hectares?|%|floors?|storeys?)\)/i);
  if (match) return match[1];
  if (/\b(?:metres?|meters?|sq\.?\s*m)\b/i.test(text)) {
    const m2 = text.match(/\b(metres?|meters?|sq\.?\s*m)\b/i);
    return m2 ? m2[1] : null;
  }
  return null;
}

export function extractTablesFromPages(pages: ExtractedPage[]): ExtractedTableDraft[] {
  const tables: ExtractedTableDraft[] = [];
  let tableIndex = 0;

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/);
    let currentSection: string | null = null;
    let i = 0;

    while (i < lines.length) {
      const line = lines[i].trim();
      if (SECTION_REGEX.test(line)) {
        currentSection = line;
      }

      // Detect Markdown pipe table: header row + separator row
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        isSeparatorRow(lines[i + 1])
      ) {
        const rawLines = new Set<string>();
        const headers = parsePipeRow(line);
        rawLines.add(lines[i]);
        rawLines.add(lines[i + 1]);

        // Check preceding line for table title
        let title: string | null = null;
        if (i > 0) {
          const prev = lines[i - 1].trim();
          if (/^(?:Table|Schedule|പട്ടിക)\b/i.test(prev) || prev.endsWith(':')) {
            title = prev.replace(/:$/, '');
            rawLines.add(lines[i - 1]);
          }
        }

        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && lines[j].trim().includes('|')) {
          const row = parsePipeRow(lines[j]);
          if (row.length > 0 && row.some((c) => c.length > 0)) {
            rows.push(row);
            rawLines.add(lines[j]);
          }
          j++;
        }

        // Check following line(s) for footnotes
        const footnoteLines: string[] = [];
        while (
          j < lines.length &&
          /^(?:Note|Footnote|\*)\s*[:.]?/i.test(lines[j].trim())
        ) {
          footnoteLines.push(lines[j].trim());
          rawLines.add(lines[j]);
          j++;
        }

        const footnotes = footnoteLines.length > 0 ? footnoteLines.join(' ') : null;
        const combinedText = [title ?? '', ...headers, footnotes ?? ''].join(' ');
        const units = detectUnits(combinedText);

        const mdParts: string[] = [];
        if (title) mdParts.push(`**${title}**`);
        if (units) mdParts.push(`Units: ${units}`);
        mdParts.push(`| ${headers.join(' | ')} |`);
        mdParts.push(`| ${headers.map(() => '---').join(' | ')} |`);
        for (const row of rows) {
          mdParts.push(`| ${row.join(' | ')} |`);
        }
        if (footnotes) mdParts.push(`Footnote: ${footnotes}`);

        tables.push({
          tableIndex: tableIndex++,
          title,
          sectionRef: currentSection,
          pageNumber: page.pageNumber,
          headers,
          rows,
          units,
          footnotes,
          markdownRepresentation: mdParts.join('\n'),
          rawLines,
        });

        i = j;
        continue;
      }

      i++;
    }
  }

  return tables;
}

interface TextSegment {
  text: string;
  chapterRef: string | null;
  sectionRef: string | null;
  subsectionRef: string | null;
  clauseRef: string | null;
  pageStart: number;
  pageEnd: number;
}

const MAX_CHUNK_CHARS = 1400;
const OVERLAP_CHARS = 150;

export function buildStructureAwareChunks(
  pages: ExtractedPage[],
  persistedTables: DocumentTable[],
  draftTables: ExtractedTableDraft[],
  ctx: ChunkContext
): Array<Omit<DocumentChunk, 'id' | 'createdAt'>> {
  const chunks: Array<Omit<DocumentChunk, 'id' | 'createdAt'>> = [];
  let chunkIndex = 0;

  // Index table raw lines by page so we don't duplicate table text inside prose chunks
  const tableLinesByPage = new Map<number, Set<string>>();
  for (const dt of draftTables) {
    let set = tableLinesByPage.get(dt.pageNumber);
    if (!set) {
      set = new Set<string>();
      tableLinesByPage.set(dt.pageNumber, set);
    }
    for (const raw of dt.rawLines) {
      set.add(raw);
    }
  }

  let currentChapter: string | null = null;
  let currentSection: string | null = null;
  let currentSubsection: string | null = null;
  let currentClause: string | null = null;

  const segments: TextSegment[] = [];
  let bufferLines: string[] = [];
  let segPageStart = pages[0]?.pageNumber ?? 1;
  let segPageEnd = segPageStart;

  const flushSegment = () => {
    const text = bufferLines.join('\n').trim();
    if (text.length > 0) {
      segments.push({
        text,
        chapterRef: currentChapter,
        sectionRef: currentSection,
        subsectionRef: currentSubsection,
        clauseRef: currentClause,
        pageStart: segPageStart,
        pageEnd: segPageEnd,
      });
    }
    bufferLines = [];
  };

  for (const page of pages) {
    const skipLines = tableLinesByPage.get(page.pageNumber);
    const lines = page.text.split(/\r?\n/);

    for (const rawLine of lines) {
      if (skipLines?.has(rawLine)) {
        continue;
      }
      const trimmed = rawLine.trim();
      if (!trimmed) {
        if (bufferLines.length > 0 && bufferLines[bufferLines.length - 1] !== '') {
          bufferLines.push('');
        }
        continue;
      }

      const chapMatch = trimmed.match(CHAPTER_REGEX);
      if (chapMatch) {
        flushSegment();
        currentChapter = trimmed;
        currentSection = null;
        currentSubsection = null;
        currentClause = null;
        segPageStart = page.pageNumber;
        segPageEnd = page.pageNumber;
        bufferLines.push(trimmed);
        continue;
      }

      if (SECTION_REGEX.test(trimmed)) {
        flushSegment();
        currentSection = trimmed;
        currentSubsection = null;
        currentClause = null;
        segPageStart = page.pageNumber;
        segPageEnd = page.pageNumber;
        bufferLines.push(trimmed);
        continue;
      }

      const subMatch = trimmed.match(SUBSECTION_REGEX);
      if (subMatch) {
        if (/^\d+$/.test(subMatch[1])) {
          currentSubsection = `(${subMatch[1]})`;
          currentClause = null;
        } else {
          currentClause = `(${subMatch[1]})`;
        }
      }

      if (bufferLines.length === 0) {
        segPageStart = page.pageNumber;
      }
      segPageEnd = page.pageNumber;
      bufferLines.push(trimmed);
    }
  }
  flushSegment();

  // Split oversized segments while preserving section/page metadata
  for (const seg of segments) {
    const parts = splitOversizedText(seg.text, MAX_CHUNK_CHARS, OVERLAP_CHARS);
    for (const part of parts) {
      const lang = detectLanguage(part);
      chunks.push({
        documentId: ctx.documentId,
        documentVersionId: ctx.documentVersionId,
        instrumentId: ctx.instrumentId,
        chunkIndex: chunkIndex++,
        content: part,
        contentMalayalam: lang === 'ml' || lang === 'mixed' ? part : null,
        chapterRef: seg.chapterRef,
        sectionRef: seg.sectionRef,
        subsectionRef: seg.subsectionRef,
        clauseRef: seg.clauseRef,
        pageStart: seg.pageStart,
        pageEnd: seg.pageEnd,
        language: lang,
        isTable: false,
        tableId: null,
        tokenCount: estimateTokenCount(part),
        qualityScore: ctx.ocrConfidence,
        metadata: {
          publicationDate: ctx.publicationDate,
          effectiveFrom: ctx.effectiveFrom,
          effectiveTo: ctx.effectiveTo,
        },
      });
    }
  }

  // Emit dedicated structured table chunks so headers, units, and footnotes stay intact
  for (const table of persistedTables) {
    const lang = detectLanguage(table.markdownRepresentation);
    chunks.push({
      documentId: ctx.documentId,
      documentVersionId: ctx.documentVersionId,
      instrumentId: ctx.instrumentId,
      chunkIndex: chunkIndex++,
      content: table.markdownRepresentation,
      contentMalayalam: lang === 'ml' || lang === 'mixed' ? table.markdownRepresentation : null,
      chapterRef: null,
      sectionRef: table.sectionRef,
      subsectionRef: null,
      clauseRef: null,
      pageStart: table.pageNumber,
      pageEnd: table.pageNumber,
      language: lang,
      isTable: true,
      tableId: table.id,
      tokenCount: estimateTokenCount(table.markdownRepresentation),
      qualityScore: ctx.ocrConfidence,
      metadata: {
        tableTitle: table.title,
        units: table.units,
        footnotes: table.footnotes,
        publicationDate: ctx.publicationDate,
        effectiveFrom: ctx.effectiveFrom,
        effectiveTo: ctx.effectiveTo,
      },
    });
  }

  return chunks;
}

function splitOversizedText(text: string, maxChars: number, overlap: number): string[] {
  if (text.length <= maxChars) return [text];

  const results: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + maxChars);
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      const lastSpace = text.lastIndexOf(' ', end);
      const cut = lastNewline > start + maxChars * 0.5 ? lastNewline : lastSpace;
      if (cut > start + maxChars * 0.4) {
        end = cut;
      }
    }
    const slice = text.slice(start, end).trim();
    if (slice.length > 0) {
      results.push(slice);
    }
    if (end >= text.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return results;
}
