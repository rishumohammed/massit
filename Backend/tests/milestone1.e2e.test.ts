import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { MemoryDatabaseAdapter } from '../src/db/memoryAdapter.js';
import { hashPassword } from '../src/middleware/auth.js';
import {
  createPdfBuffer,
  KPBR_AMENDMENT_2023,
  KPBR_PRINCIPAL_2019,
  KPBR_SPECIAL_ORDER_2024,
} from '../fixtures/kpbrFixtures.js';

describe('Milestone 1 End-to-End Verification (Section 16)', () => {
  let db: MemoryDatabaseAdapter;
  let storageDir: string;
  let app: ReturnType<typeof createApp>;

  let adminToken: string;
  let userAToken: string;
  let userBToken: string;
  let userAId: string;

  let seriesId: string;
  let principalDocId: string;
  let principalInstrumentId: string;
  let amendmentDocId: string;
  let amendmentInstrumentId: string;
  let specialOrderDocId: string;
  let specialOrderInstrumentId: string;
  let chatSessionId: string;

  beforeAll(async () => {
    db = new MemoryDatabaseAdapter();
    await db.init();

    storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'massit-m1-e2e-'));
    app = createApp({
      db,
      jwtSecret: 'milestone1-test-secret-key-at-least-32-chars',
      storageDir,
      disableRateLimit: true,
    });

    // Seed Super Admin user
    const adminHash = await hashPassword('AdminPass123!');
    const adminUser = await db.createUser({
      email: 'admin@massit.test',
      passwordHash: adminHash,
      fullName: 'System Administrator',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(adminUser.id, 'super_admin');

    // Seed Individual Users A and B
    const userAHash = await hashPassword('UserAPass123!');
    const userA = await db.createUser({
      email: 'usera@massit.test',
      passwordHash: userAHash,
      fullName: 'Test User A',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(userA.id, 'individual_user');
    userAId = userA.id;

    const userBHash = await hashPassword('UserBPass123!');
    const userB = await db.createUser({
      email: 'userb@massit.test',
      passwordHash: userBHash,
      fullName: 'Test User B',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(userB.id, 'individual_user');

    // Login as Admin, User A, and User B
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@massit.test', password: 'AdminPass123!' })
      .expect(200);
    adminToken = adminLogin.body.accessToken;

    const userALogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'usera@massit.test', password: 'UserAPass123!' })
      .expect(200);
    userAToken = userALogin.body.accessToken;

    const userBLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'userb@massit.test', password: 'UserBPass123!' })
      .expect(200);
    userBToken = userBLogin.body.accessToken;

    // Create KPBR Regulatory Series
    const seriesRes = await request(app)
      .post('/api/v1/admin/regulatory-series')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kerala Panchayat Building Rules',
        code: 'KPBR',
        jurisdiction: 'Kerala (Grama Panchayats)',
        description: 'Principal rules, amendments, and special orders for Grama Panchayats.',
      })
      .expect(201);
    seriesId = seriesRes.body.series.id;
  });

  afterAll(async () => {
    await fs.rm(storageDir, { recursive: true, force: true });
  });

  it('Steps 1-2: uploads KPBR principal regulation PDF and extracts text, sections, tables, and page references', async () => {
    const pdfBuffer = createPdfBuffer(KPBR_PRINCIPAL_2019.pages);

    const res = await request(app)
      .post('/api/v1/admin/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', KPBR_PRINCIPAL_2019.title)
      .field('referenceNumber', KPBR_PRINCIPAL_2019.referenceNumber)
      .field('issuingAuthority', KPBR_PRINCIPAL_2019.issuingAuthority)
      .field('language', KPBR_PRINCIPAL_2019.language)
      .field('versionNumber', KPBR_PRINCIPAL_2019.versionLabel)
      .field('publicationDate', KPBR_PRINCIPAL_2019.publicationDate)
      .field('effectiveFrom', KPBR_PRINCIPAL_2019.effectiveFrom)
      .field('instrumentType', KPBR_PRINCIPAL_2019.instrumentType)
      .field('seriesId', seriesId)
      .field('jurisdiction', KPBR_PRINCIPAL_2019.jurisdiction)
      .field('defaultAccessPolicy', 'deny')
      .field('autoPublish', 'true')
      .attach('file', pdfBuffer, {
        filename: KPBR_PRINCIPAL_2019.filename,
        contentType: 'application/pdf',
      })
      .expect(201);

    expect(res.body.document).toBeDefined();
    expect(res.body.version).toBeDefined();
    expect(res.body.instrument).toBeDefined();
    expect(res.body.ingestion).toBeDefined();

    principalDocId = res.body.document.id;
    principalInstrumentId = res.body.instrument.id;

    expect(res.body.document.status).toBe('published');
    expect(res.body.ingestion.job.status).toBe('published');
    expect(res.body.ingestion.chunksCreated).toBeGreaterThan(0);
    expect(res.body.ingestion.tablesExtracted).toBeGreaterThanOrEqual(1);

    // Verify extracted chunks retain section, chapter, and page metadata
    const chunks = await db.listDocumentChunksByDocument(principalDocId);
    expect(chunks.length).toBeGreaterThan(0);
    const rule23Chunk = chunks.find(
      (c) =>
        (c.sectionRef && c.sectionRef.includes('Rule 23')) ||
        c.content.includes('Rule 23'),
    );
    expect(rule23Chunk).toBeDefined();
    expect(rule23Chunk!.pageStart).toBe(2);
    expect(rule23Chunk!.metadata.effectiveFrom).toBe(KPBR_PRINCIPAL_2019.effectiveFrom);

    // Verify extracted table preserves headers, rows, and page number
    const tables = await db.listDocumentTablesByVersion(res.body.version.id);
    expect(tables.length).toBeGreaterThanOrEqual(1);
    expect(tables[0].pageNumber).toBe(2);
    expect(tables[0].headers.length).toBeGreaterThanOrEqual(4);
    expect(tables[0].rows.length).toBeGreaterThanOrEqual(3);
  });

  it('Steps 3-4: uploads an amendment as a separate instrument and links it to the release and affected provisions', async () => {
    const pdfBuffer = createPdfBuffer(KPBR_AMENDMENT_2023.pages);

    const uploadRes = await request(app)
      .post('/api/v1/admin/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', KPBR_AMENDMENT_2023.title)
      .field('referenceNumber', KPBR_AMENDMENT_2023.referenceNumber)
      .field('issuingAuthority', KPBR_AMENDMENT_2023.issuingAuthority)
      .field('language', KPBR_AMENDMENT_2023.language)
      .field('versionNumber', KPBR_AMENDMENT_2023.versionLabel)
      .field('publicationDate', KPBR_AMENDMENT_2023.publicationDate)
      .field('effectiveFrom', KPBR_AMENDMENT_2023.effectiveFrom)
      .field('defaultAccessPolicy', 'deny')
      .field('autoPublish', 'true')
      .attach('file', pdfBuffer, {
        filename: KPBR_AMENDMENT_2023.filename,
        contentType: 'application/pdf',
      })
      .expect(201);

    amendmentDocId = uploadRes.body.document.id;
    expect(uploadRes.body.document.status).toBe('published');
    expect(uploadRes.body.ingestion.job.status).toBe('published');

    const amendRes = await request(app)
      .post('/api/v1/admin/amendments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        seriesId,
        documentId: amendmentDocId,
        documentVersionId: uploadRes.body.version.id,
        targetInstrumentId: principalInstrumentId,
        title: KPBR_AMENDMENT_2023.title,
        referenceNumber: KPBR_AMENDMENT_2023.referenceNumber,
        issuingAuthority: KPBR_AMENDMENT_2023.issuingAuthority,
        publicationDate: KPBR_AMENDMENT_2023.publicationDate,
        effectiveFrom: KPBR_AMENDMENT_2023.effectiveFrom,
        jurisdiction: KPBR_AMENDMENT_2023.jurisdiction,
        reviewStatus: 'approved',
        affectedProvisions: [
          {
            chapterRef: 'Chapter III',
            sectionRef: 'Rule 23',
            clauseRef: 'Rule 23(1)',
            operation: 'replace_provision',
            summary: 'Reduces front setback to 2.0m for plots up to 125 sq.m on roads up to 5.0m wide.',
          },
        ],
      })
      .expect(201);

    amendmentInstrumentId = amendRes.body.amendment.id;
    expect(amendRes.body.relationship.relationshipType).toBe('amends');
    expect(amendRes.body.relationship.targetInstrumentId).toBe(principalInstrumentId);
    expect(amendRes.body.affectedProvisions).toHaveLength(1);
    expect(amendRes.body.affectedProvisions[0].clauseRef).toBe('Rule 23(1)');
  });

  it('Steps 5-6: uploads an independent special order and links it to the applicable regulation', async () => {
    const pdfBuffer = createPdfBuffer(KPBR_SPECIAL_ORDER_2024.pages);

    const uploadRes = await request(app)
      .post('/api/v1/admin/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', KPBR_SPECIAL_ORDER_2024.title)
      .field('referenceNumber', KPBR_SPECIAL_ORDER_2024.referenceNumber)
      .field('issuingAuthority', KPBR_SPECIAL_ORDER_2024.issuingAuthority)
      .field('language', KPBR_SPECIAL_ORDER_2024.language)
      .field('versionNumber', KPBR_SPECIAL_ORDER_2024.versionLabel)
      .field('publicationDate', KPBR_SPECIAL_ORDER_2024.publicationDate)
      .field('effectiveFrom', KPBR_SPECIAL_ORDER_2024.effectiveFrom)
      .field('effectiveTo', KPBR_SPECIAL_ORDER_2024.effectiveTo!)
      .field('defaultAccessPolicy', 'deny')
      .field('autoPublish', 'true')
      .attach('file', pdfBuffer, {
        filename: KPBR_SPECIAL_ORDER_2024.filename,
        contentType: 'application/pdf',
      })
      .expect(201);

    specialOrderDocId = uploadRes.body.document.id;
    expect(uploadRes.body.document.status).toBe('published');
    expect(uploadRes.body.ingestion.job.status).toBe('published');

    // Create Special Order independently first
    const soRes = await request(app)
      .post('/api/v1/admin/special-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        seriesId,
        documentId: specialOrderDocId,
        documentVersionId: uploadRes.body.version.id,
        title: KPBR_SPECIAL_ORDER_2024.title,
        referenceNumber: KPBR_SPECIAL_ORDER_2024.referenceNumber,
        issuingAuthority: KPBR_SPECIAL_ORDER_2024.issuingAuthority,
        publicationDate: KPBR_SPECIAL_ORDER_2024.publicationDate,
        effectiveFrom: KPBR_SPECIAL_ORDER_2024.effectiveFrom,
        effectiveTo: KPBR_SPECIAL_ORDER_2024.effectiveTo,
        jurisdiction: KPBR_SPECIAL_ORDER_2024.jurisdiction,
        reviewStatus: 'approved',
        applicability: [
          {
            category: 'Residential (Group A1)',
            jurisdiction: 'Notified Hill-Area Grama Panchayats',
            conditionText: 'Applies to Rule 23 and Rule 24 for plots up to 100 sq.m plinth area.',
          },
        ],
      })
      .expect(201);

    specialOrderInstrumentId = soRes.body.specialOrder.id;

    // Link Special Order to KPBR 2019 Principal Regulation
    const linkRes = await request(app)
      .post(`/api/v1/admin/special-orders/${specialOrderInstrumentId}/link`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        targetInstrumentId: principalInstrumentId,
        relationshipType: 'applies_to',
        description: 'Applies to Rule 23 and Rule 24 of KPBR 2019 in hill-area Panchayats.',
      })
      .expect(201);

    expect(linkRes.body.relationship.sourceInstrumentId).toBe(specialOrderInstrumentId);
    expect(linkRes.body.relationship.targetInstrumentId).toBe(principalInstrumentId);
    expect(linkRes.body.relationship.relationshipType).toBe('applies_to');

    // Verify chronological regulatory timeline
    const timelineRes = await request(app)
      .get(`/api/v1/admin/regulatory-series/${seriesId}/timeline`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(timelineRes.body.timeline.length).toBeGreaterThanOrEqual(3);
  });

  it('Step 7 & Permission Isolation: principal regulation access does not auto-grant amendments or special orders', async () => {
    // Grant User A access ONLY to Principal Regulation
    await request(app)
      .post('/api/v1/admin/document-permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        documentId: principalDocId,
        userId: userAId,
        effect: 'allow',
        reason: 'Milestone 1 test access to KPBR principal regulation',
      })
      .expect(201);

    const userADocs = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);
    expect(userADocs.body.documents.map((d: { id: string }) => d.id)).toEqual([principalDocId]);

    // User A must be denied access to amendment and special order
    await request(app)
      .get(`/api/v1/documents/${amendmentDocId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/documents/${specialOrderDocId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);

    // User B has no permissions at all
    const userBDocs = await request(app)
      .get('/api/v1/documents')
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(200);
    expect(userBDocs.body.documents).toEqual([]);

    // Now grant User A explicit access to Amendment and Special Order as well
    await request(app)
      .post('/api/v1/admin/document-permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        documentId: amendmentDocId,
        userId: userAId,
        effect: 'allow',
        reason: 'Explicit grant for amendment',
      })
      .expect(201);

    await request(app)
      .post('/api/v1/admin/document-permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        documentId: specialOrderDocId,
        userId: userAId,
        effect: 'allow',
        reason: 'Explicit grant for special order',
      })
      .expect(201);
  });

  it('Steps 8-10: answers English and Malayalam questions about the same provision with verifiable citations', async () => {
    const sessionRes = await request(app)
      .post('/api/v1/chat/sessions')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ title: 'KPBR Rule 23 Inquiry', language: 'en' })
      .expect(201);
    chatSessionId = sessionRes.body.session.id;

    // Step 8: English question
    const enRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'What is the minimum front setback for a residential building under KPBR Rule 23?',
        language: 'en',
      })
      .expect(201);

    expect(enRes.body.ragResponse.insufficientEvidence).toBe(false);
    expect(enRes.body.ragResponse.language).toBe('en');
    expect(enRes.body.ragResponse.citations.length).toBeGreaterThan(0);

    const enPrincipalCitation = enRes.body.ragResponse.citations.find(
      (c: { documentId: string }) => c.documentId === principalDocId,
    );
    expect(enPrincipalCitation).toBeDefined();
    expect(enPrincipalCitation.documentTitle).toBe(KPBR_PRINCIPAL_2019.title);
    expect(enPrincipalCitation.versionNumber).toBe(KPBR_PRINCIPAL_2019.versionLabel);
    expect(enPrincipalCitation.pageNumber).toBe(2);
    expect(enPrincipalCitation.sectionRef).toContain('Rule 23');

    // Step 9: Malayalam question about the same provision
    const mlRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'കെ.പി.ബി.ആർ റൂൾ 23 പ്രകാരം റെസിഡൻഷ്യൽ കെട്ടിടത്തിന് വേണ്ട കുറഞ്ഞ ഫ്രണ്ട് സെറ്റ്ബാക്ക് എത്രയാണ്?',
        language: 'ml',
      })
      .expect(201);

    expect(mlRes.body.ragResponse.insufficientEvidence).toBe(false);
    expect(mlRes.body.ragResponse.language).toBe('ml');
    expect(mlRes.body.ragResponse.citations.length).toBeGreaterThan(0);

    const mlPrincipalCitation = mlRes.body.ragResponse.citations.find(
      (c: { documentId: string }) => c.documentId === principalDocId,
    );
    expect(mlPrincipalCitation).toBeDefined();
    expect(mlPrincipalCitation.documentTitle).toBe(KPBR_PRINCIPAL_2019.title);
    expect(mlPrincipalCitation.versionNumber).toBe(KPBR_PRINCIPAL_2019.versionLabel);
    expect(mlPrincipalCitation.pageNumber).toBe(2);

    // Step 10 (SSE streaming check)
    const sseRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'What is the maximum coverage under Rule 28?',
        stream: true,
      })
      .expect(200);

    expect(sseRes.headers['content-type']).toContain('text/event-stream');
    expect(sseRes.text).toContain('event: meta');
    expect(sseRes.text).toContain('event: token');
    expect(sseRes.text).toContain('event: citations');
    expect(sseRes.text).toContain('event: done');
  });

  it('Step 11: handles historical-date questions with date-aware applicability', async () => {
    const histRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'What was the minimum front setback for residential buildings under Rule 23 as of 2021-05-01?',
        asOfDate: '2021-05-01',
      })
      .expect(201);

    expect(histRes.body.ragResponse.insufficientEvidence).toBe(false);
    const citedDocIds = histRes.body.ragResponse.citations.map(
      (c: { documentId: string }) => c.documentId,
    );

    // Principal 2019 (effective 2019-11-08) applies on 2021-05-01
    expect(citedDocIds).toContain(principalDocId);
    // Amendment 2023 (effective 2023-06-01) and Special Order 2024 (effective 2024-02-01) must NOT apply on 2021-05-01
    expect(citedDocIds).not.toContain(amendmentDocId);
    expect(citedDocIds).not.toContain(specialOrderDocId);

    // Also verify date-aware related instruments endpoint
    const rel2021 = await request(app)
      .get(`/api/v1/documents/${principalDocId}/related?asOfDate=2021-05-01`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);
    expect(
      rel2021.body.related.filter((r: { isApplicableOnDate: boolean }) => r.isApplicableOnDate),
    ).toHaveLength(0);

    const rel2025 = await request(app)
      .get(`/api/v1/documents/${principalDocId}/related?asOfDate=2025-01-01`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);
    expect(
      rel2025.body.related.filter((r: { isApplicableOnDate: boolean }) => r.isApplicableOnDate).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('Step 12: denies retrieval and source access immediately when document is disabled, and handles unsupported questions safely', async () => {
    // Unsupported question while documents are still enabled -> safe no-answer
    const unsupportedRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'What is the maximum loan-to-value ratio for agricultural gold loans?',
      })
      .expect(201);

    expect(unsupportedRes.body.ragResponse.insufficientEvidence).toBe(true);
    expect(unsupportedRes.body.ragResponse.citations).toEqual([]);

    // Disable all three documents for User A (explicit deny)
    for (const docId of [principalDocId, amendmentDocId, specialOrderDocId]) {
      await request(app)
        .post('/api/v1/admin/document-permissions')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          documentId: docId,
          userId: userAId,
          effect: 'deny',
          reason: 'Disabled for Milestone 1 Step 12 verification',
        })
        .expect(201);
    }

    // Source document metadata and PDF file access must be immediately denied
    await request(app)
      .get(`/api/v1/documents/${principalDocId}`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/documents/${principalDocId}/file`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);

    // Retrieval in chat must also be immediately denied (no cached bypass)
    const deniedChatRes = await request(app)
      .post(`/api/v1/chat/sessions/${chatSessionId}/messages`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        content: 'What is the minimum front setback for a residential building under KPBR Rule 23?',
      })
      .expect(201);

    expect(deniedChatRes.body.ragResponse.insufficientEvidence).toBe(true);
    expect(deniedChatRes.body.ragResponse.citations).toEqual([]);
  });
});
