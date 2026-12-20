/**
 * Representative KPBR (Kerala Panchayat Building Rules) test fixtures
 * for Milestone 1 End-to-End verification (Section 16).
 */

export interface FixtureDocumentSpec {
  key: string;
  title: string;
  referenceNumber: string;
  issuingAuthority: string;
  jurisdiction: string;
  instrumentType: 'principal_regulation' | 'major_release' | 'amendment' | 'special_order' | 'circular';
  language: 'en' | 'ml' | 'mixed';
  publicationDate: string;
  effectiveFrom: string;
  effectiveTo?: string;
  versionLabel: string;
  filename: string;
  pages: string[];
}

/**
 * Builds a valid multi-page PDF 1.4 buffer from an array of page text strings.
 * Escapes PDF string literals so pdf-parse extracts each page cleanly.
 */
export function createPdfBuffer(pages: string[]): Buffer {
  const objects: string[] = [];

  // 1: Catalog, 2: Pages, 3: Font
  const pageObjStart = 4;
  const pageRefs: string[] = [];

  pages.forEach((_, idx) => {
    const pageObjNum = pageObjStart + idx * 2;
    pageRefs.push(`${pageObjNum} 0 R`);
  });

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pages.length} >>\nendobj\n`);
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`
  );

  pages.forEach((pageText, idx) => {
    const pageObjNum = pageObjStart + idx * 2;
    const contentObjNum = pageObjNum + 1;

    const lines = pageText.split(/\r?\n/);
    const streamLines: string[] = ['BT', '/F1 10 Tf', '50 750 Td', '14 TL'];
    for (const line of lines) {
      const escaped = line
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)')
        .replace(/[^\x20-\x7E]/g, ' ');
      streamLines.push(`(${escaped}) Tj T*`);
    }
    streamLines.push('ET');
    const stream = streamLines.join('\n');

    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentObjNum} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export const KPBR_PRINCIPAL_2019: FixtureDocumentSpec = {
  key: 'kpbr-principal-2019',
  title: 'Kerala Panchayat Building Rules, 2019',
  referenceNumber: 'G.O.(P) No. 78/2019/LSGD',
  issuingAuthority: 'Local Self Government Department, Government of Kerala',
  jurisdiction: 'Kerala (Grama Panchayats)',
  instrumentType: 'principal_regulation',
  language: 'en',
  publicationDate: '2019-11-02',
  effectiveFrom: '2019-11-08',
  versionLabel: 'v1.0 (Principal 2019)',
  filename: 'kpbr_2019_principal.pdf',
  pages: [
    [
      'KERALA PANCHAYAT BUILDING RULES, 2019',
      'G.O.(P) No. 78/2019/LSGD dated 02/11/2019',
      '',
      'Chapter I - Preliminary',
      'Rule 1. Short title, extent and commencement.',
      '(1) These rules may be called the Kerala Panchayat Building Rules, 2019.',
      '(2) They shall apply to all Grama Panchayats in the State of Kerala.',
      '(3) They shall come into force on 8th November 2019.',
      '',
      'Rule 2. Definitions.',
      '(1) "Front yard" means an open space extending laterally along the front side of a plot and forming part of the plot.',
      '(2) "Building height" means the vertical distance measured from the average level of the ground around and contiguous to the building to the highest point of the building.',
    ].join('\n'),
    [
      'Chapter III - General Building Requirements',
      'Rule 23. Front setback and minimum open spaces.',
      '(1) Every residential building shall have a minimum front setback of 3.0 meters from the street boundary or road widening line.',
      '(2) For plots abutting National Highways or State Highways, the minimum front setback shall be 4.5 meters.',
      '',
      'Table 1: Minimum Setback Distances by Plot Area and Building Category',
      '| Plot Area (sq.m) | Building Category | Front Setback (m) | Rear Setback (m) | Side Setback (m) |',
      '|---|---|---|---|---|',
      '| Up to 125 sq.m | Residential (Group A1) | 3.0 m | 1.5 m | 1.0 m |',
      '| 126 to 300 sq.m | Residential (Group A1) | 3.0 m | 2.0 m | 1.2 m |',
      '| Above 300 sq.m | Commercial (Group F) | 4.5 m | 3.0 m | 2.0 m |',
    ].join('\n'),
    [
      'Chapter III - General Building Requirements (Continued)',
      'Rule 24. Rear and side setbacks.',
      '(1) Every building up to 10 meters in height shall have a minimum rear yard of 1.5 meters and side yard of 1.0 meter.',
      '(2) Where a side yard abuts a public street, the minimum side setback shall be 2.0 meters.',
      '',
      'Rule 28. Coverage and Floor Area Ratio (FAR).',
      '(1) The maximum permissible coverage for Group A1 residential buildings in Grama Panchayats is 65 percent of the plot area.',
      '(2) The maximum permissible Floor Area Ratio (FAR) without additional fee is 2.0.',
    ].join('\n'),
  ],
};

export const KPBR_AMENDMENT_2023: FixtureDocumentSpec = {
  key: 'kpbr-amendment-2023',
  title: 'Kerala Panchayat Building (Amendment) Rules, 2023',
  referenceNumber: 'G.O.(P) No. 45/2023/LSGD',
  issuingAuthority: 'Local Self Government Department, Government of Kerala',
  jurisdiction: 'Kerala (Grama Panchayats)',
  instrumentType: 'amendment',
  language: 'en',
  publicationDate: '2023-05-10',
  effectiveFrom: '2023-06-01',
  versionLabel: 'Amendment 2023',
  filename: 'kpbr_2023_amendment.pdf',
  pages: [
    [
      'KERALA PANCHAYAT BUILDING (AMENDMENT) RULES, 2023',
      'G.O.(P) No. 45/2023/LSGD dated 10/05/2023',
      'Effective from 1st June 2023',
      '',
      'Rule 1. Short title and commencement.',
      '(1) These rules may be called the Kerala Panchayat Building (Amendment) Rules, 2023.',
      '(2) They shall come into force on the 1st day of June, 2023.',
      '',
      'Rule 2. Amendment of Rule 23.',
      'In the Kerala Panchayat Building Rules, 2019, in Rule 23, for sub-rule (1), the following sub-rule shall be substituted:',
      '"(1) Every residential building on a plot up to 125 sq.m abutting a panchayat road up to 5.0 meters wide shall have a minimum front setback of 2.0 meters instead of 3.0 meters."',
    ].join('\n'),
  ],
};

export const KPBR_SPECIAL_ORDER_2024: FixtureDocumentSpec = {
  key: 'kpbr-special-order-2024',
  title: 'Special Order on Hill-Area Setback Relaxation for Small Residential Plots',
  referenceNumber: 'G.O.(Ms) No. 12/2024/LSGD',
  issuingAuthority: 'Local Self Government Department, Government of Kerala',
  jurisdiction: 'Notified Hill-Area Grama Panchayats, Kerala',
  instrumentType: 'special_order',
  language: 'en',
  publicationDate: '2024-01-15',
  effectiveFrom: '2024-02-01',
  effectiveTo: '2027-01-31',
  versionLabel: 'Special Order 2024',
  filename: 'kpbr_2024_special_order.pdf',
  pages: [
    [
      'GOVERNMENT OF KERALA - SPECIAL ORDER',
      'G.O.(Ms) No. 12/2024/LSGD dated 15/01/2024',
      'Effective from 01/02/2024 to 31/01/2027',
      '',
      'Subject: Relaxation of rear and side setbacks for small residential plots in notified hill-area Grama Panchayats.',
      '',
      'Section 1. Applicability.',
      'This Special Order applies to Rule 23 and Rule 24 of the Kerala Panchayat Building Rules, 2019 in notified hill-area Grama Panchayats.',
      '',
      'Section 2. Special Relaxation.',
      'For single-family residential buildings up to 100 sq.m plinth area on sloped terrain, the minimum rear setback under Rule 24(1) may be reduced to 1.0 meter subject to retaining wall certification.',
    ].join('\n'),
  ],
};
