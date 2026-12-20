import type { LanguageCode } from '../types/domain.js';
import { detectLanguage } from '../ingestion/language.js';

// Bilingual glossary mapping Malayalam <-> English regulatory & building terms
// for cross-language keyword/BM25 retrieval without losing exact legal terms.
const BILINGUAL_GLOSSARY: ReadonlyArray<{ en: string[]; ml: string[] }> = [
  {
    en: ['setback', 'front setback', 'rear setback', 'side setback', 'open space', 'yard'],
    ml: ['അകലം', 'സെറ്റ്ബാക്ക്', 'മുൻവശം', 'പിൻവശം', 'വശം'],
  },
  {
    en: ['building', 'structure', 'construction'],
    ml: ['കെട്ടിടം', 'കെട്ടിട', 'നിർമ്മാണം'],
  },
  {
    en: ['height', 'building height', 'maximum height'],
    ml: ['ഉയരം', 'കെട്ടിടത്തിന്റെ ഉയരം'],
  },
  {
    en: ['road', 'road width', 'street', 'access'],
    ml: ['റോഡ്', 'റോഡിന്റെ വീതി', 'വീതി', 'വഴി'],
  },
  {
    en: ['kpbr', 'kerala panchayat building rules'],
    ml: ['കെ.പി.ബി.ആർ', 'കേരള പഞ്ചായത്ത് കെട്ടിട നിർമ്മാണ ചട്ടങ്ങൾ'],
  },
  {
    en: ['rule', 'section', 'clause', 'provision'],
    ml: ['ചട്ടം', 'വകുപ്പ്', 'വ്യവസ്ഥ'],
  },
  {
    en: ['amendment', 'modified', 'substituted'],
    ml: ['ഭേദഗതി', 'മാറ്റം'],
  },
  {
    en: ['special order', 'government order', 'exemption', 'relaxation'],
    ml: ['പ്രത്യേക ഉത്തരവ്', 'ഉത്തരവ്', 'ഇളവ്'],
  },
  {
    en: ['residential', 'house', 'dwelling'],
    ml: ['താമസ', 'വീട്', 'ഭവന'],
  },
  {
    en: ['commercial', 'shop', 'mercantile'],
    ml: ['വാണിജ്യ', 'കട'],
  },
  {
    en: ['far', 'floor area ratio', 'coverage'],
    ml: ['എഫ്.എ.ആർ', 'കവറേജ്', 'വിസ്തീർണ്ണം'],
  },
  {
    en: ['parking', 'vehicle'],
    ml: ['പാർക്കിംഗ്', 'വാഹന'],
  },
  {
    en: ['permit', 'approval', 'sanction'],
    ml: ['അനുമതി', 'പെർമിറ്റ്', 'അംഗീകാരം'],
  },
  {
    en: ['metre', 'meter', 'metres', 'm'],
    ml: ['മീറ്റർ'],
  },
];

export interface ExpandedQuery {
  originalQuery: string;
  normalizedQuery: string;
  bilingualTerms: string[];
  detectedLanguage: LanguageCode;
  extractedAsOfDate?: string;
}

export function extractDateFromQuery(queryText: string): string | undefined {
  // 1. Explicit ISO date YYYY-MM-DD
  const isoMatch = queryText.match(/\b(19\d{2}|20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return isoMatch[0];
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = queryText.match(/\b(0?[1-9]|[12]\d|3[01])[\/\-](0?[1-9]|1[0-2])[\/\-](19\d{2}|20\d{2})\b/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    return `${dmyMatch[3]}-${month}-${day}`;
  }

  // 3. Historical year references: "in 2020", "as of 2021", "during 2019", "2020-ൽ", "2020 ലെ"
  const yearContextMatch = queryText.match(
    /(?:\b(?:in|of|as of|on|during|for|before|until)\s+|)(19\d{2}|20\d{2})(?:\s*(?:-ൽ|ൽ|ലെ|യിലെ))?/i
  );
  if (yearContextMatch) {
    const lower = queryText.toLowerCase();
    const year = yearContextMatch[1];
    // Only treat bare year as date filter if accompanied by temporal cues
    if (
      /\b(in|as of|on|during|effective|applicable|applied|historical|was|were|before|until)\b/i.test(lower) ||
      /(?:ൽ|ലെ|പ്രാബല്യം|ആയിരുന്ന|തീയതി)/.test(queryText)
    ) {
      return `${year}-06-30`;
    }
  }

  return undefined;
}

export function expandCrossLanguageQuery(
  queryText: string,
  explicitLanguage?: LanguageCode
): ExpandedQuery {
  const detectedLanguage = explicitLanguage ?? detectLanguage(queryText);
  const lower = queryText.toLowerCase().normalize('NFC');
  const bilingualTerms = new Set<string>();

  for (const entry of BILINGUAL_GLOSSARY) {
    const enHit = entry.en.some((t) => lower.includes(t));
    const mlHit = entry.ml.some((t) => lower.includes(t));

    if (enHit) {
      for (const ml of entry.ml) bilingualTerms.add(ml);
    }
    if (mlHit) {
      for (const en of entry.en) bilingualTerms.add(en);
    }
  }

  const extra = Array.from(bilingualTerms);
  const normalizedQuery =
    extra.length > 0 ? `${queryText.trim()} ${extra.join(' ')}` : queryText.trim();

  return {
    originalQuery: queryText,
    normalizedQuery,
    bilingualTerms: extra,
    detectedLanguage,
    extractedAsOfDate: extractDateFromQuery(queryText),
  };
}
