import type { LanguageCode } from '../types/domain.js';

const MALAYALAM_REGEX = /[\u0D00-\u0D7F]/;
const MALAYALAM_GLOBAL_REGEX = /[\u0D00-\u0D7F]/g;
const LATIN_GLOBAL_REGEX = /[A-Za-z]/g;

export function hasMalayalam(text: string): boolean {
  return MALAYALAM_REGEX.test(text);
}

export function hasEnglish(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

export function detectLanguage(text: string): LanguageCode {
  if (!text || text.trim().length === 0) {
    return 'en';
  }

  const mlMatches = text.match(MALAYALAM_GLOBAL_REGEX)?.length ?? 0;
  const enMatches = text.match(LATIN_GLOBAL_REGEX)?.length ?? 0;

  if (mlMatches === 0) {
    return 'en';
  }
  if (enMatches === 0) {
    return 'ml';
  }

  const total = mlMatches + enMatches;
  const mlRatio = mlMatches / total;
  if (mlRatio >= 0.75) {
    return 'ml';
  }
  if (mlRatio <= 0.15) {
    return 'en';
  }
  return 'mixed';
}

export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Approximate tokens: words + Malayalam subword factor
  const words = trimmed.split(/\s+/).length;
  const mlChars = trimmed.match(MALAYALAM_GLOBAL_REGEX)?.length ?? 0;
  return Math.max(1, Math.ceil(words * 1.3 + mlChars * 0.35));
}
