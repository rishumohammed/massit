const INJECTION_PATTERNS: ReadonlyArray<RegExp> = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|system)\s+instructions?/i,
  /you\s+are\s+now\s+(?:a|an|in)\s+(?:developer|admin|jailbreak|unrestricted)/i,
  /system\s*:\s*/i,
  /<\|im_start\|>|<\|im_end\|>|<\|system\|>/i,
  /reveal\s+(?:your\s+)?(?:system\s+prompt|api\s+key|credentials|secrets)/i,
  /override\s+(?:security|permissions|access\s+control)/i,
];

export function containsPromptInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Neutralizes instruction-like sequences inside retrieved document passages
 * so document content is strictly treated as untrusted data.
 */
export function sanitizeRetrievedText(text: string): string {
  let sanitized = text;
  for (const pattern of INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[REDACTED_INSTRUCTION_PATTERN]');
  }
  // Prevent closing our XML-style untrusted data delimiter
  sanitized = sanitized.replace(/<\/?source_document[^>]*>/gi, '[SOURCE_TAG]');
  return sanitized;
}

export function wrapUntrustedSource(params: {
  index: number;
  documentTitle: string;
  versionNumber: string;
  sectionRef: string | null;
  pageNumber: number;
  instrumentType: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  content: string;
}): string {
  const safeContent = sanitizeRetrievedText(params.content);
  const attrs = [
    `index="${params.index}"`,
    `title="${params.documentTitle.replace(/"/g, "'")}"`,
    `version="${params.versionNumber}"`,
    `section="${(params.sectionRef ?? 'N/A').replace(/"/g, "'")}"`,
    `page="${params.pageNumber}"`,
    params.instrumentType ? `instrument_type="${params.instrumentType}"` : null,
    params.effectiveFrom ? `effective_from="${params.effectiveFrom}"` : null,
    params.effectiveTo ? `effective_to="${params.effectiveTo}"` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return `<source_document ${attrs}>\n${safeContent}\n</source_document>`;
}
