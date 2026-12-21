import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { MemoryDatabaseAdapter } from '../src/db/memoryAdapter.js';
import { hashPassword } from '../src/middleware/auth.js';
import { stripChunkOverlap } from '../src/services/documentContentService.js';

describe('Document Content, Index & Search Endpoints', () => {
  let db: MemoryDatabaseAdapter;
  let storageDir: string;
  let app: ReturnType<typeof createApp>;

  let adminToken: string;
  let userAToken: string;
  let userBToken: string;
  let userAId: string;
  let docId: string;
  let restrictedDocId: string;

  beforeAll(async () => {
    db = new MemoryDatabaseAdapter();
    await db.init();
    storageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'massit-content-test-'));

    app = createApp({
      db,
      jwtSecret: 'document-content-test-secret-key-at-least-32',
      storageDir,
      disableRateLimit: true,
    });

    const adminUser = await db.createUser({
      email: 'admin@content.test',
      passwordHash: await hashPassword('AdminPass123!'),
      fullName: 'Admin',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(adminUser.id, 'super_admin');

    const userA = await db.createUser({
      email: 'usera@content.test',
      passwordHash: await hashPassword('UserAPass123!'),
      fullName: 'Reader User A',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(userA.id, 'individual_user');
    userAId = userA.id;

    const userB = await db.createUser({
      email: 'userb@content.test',
      passwordHash: await hashPassword('UserBPass123!'),
      fullName: 'Restricted User B',
      status: 'active',
      usageLimitTokens: null,
    });
    await db.assignRole(userB.id, 'individual_user');

    adminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@content.test', password: 'AdminPass123!' })
    ).body.accessToken;

    userAToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'usera@content.test', password: 'UserAPass123!' })
    ).body.accessToken;

    userBToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'userb@content.test', password: 'UserBPass123!' })
    ).body.accessToken;

    // Upload a structured multi-chapter text document with a table and long section
    const longClause =
      'Every residential building plot abutting a public road shall maintain a clear front setback. ' +
      'Where the street width exceeds twelve metres, additional building line offsets apply as notified by the Panchayat. '.repeat(
        10,
      );

    const sampleDocText = [
      '--- Page 1 ---',
      'CHAPTER I: PRELIMINARY',
      'Rule 1. Short title and commencement',
      '(1) These rules may be called the Digital Reader Test Building Rules.',
      '(2) They shall come into force at once across all Grama Panchayats.',
      '',
      '--- Page 2 ---',
      'CHAPTER II: SETBACKS AND COVERAGE',
      'Rule 24. Minimum Setbacks for Residential Buildings',
      longClause,
      '',
      'Table 1: Minimum Setback Distances (in metres)',
      '| Occupancy | Front Setback | Rear Setback |',
      '| --- | --- | --- |',
      '| Group A1 Residential | 3.0 m | 1.5 m |',
      '| Group B Educational | 6.0 m | 3.0 m |',
      'Note: Corner plots require secondary road clearance.',
      '',
      '--- Page 3 ---',
      'Rule 25. Special Malayalam Clause',
      'കെട്ടിട നിർമ്മാണ ചട്ടങ്ങൾ പ്രകാരം മുൻവശത്തെ അകലം പാലിക്കേണ്ടതാണ്.',
    ].join('\n');

    const uploadRes = await request(app)
      .post('/api/v1/admin/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Digital Reader Test Rules 2025')
      .field('referenceNumber', 'G.O.(P) No. 99/2025')
      .field('issuingAuthority', 'LSGD Kerala')
      .field('language', 'mixed')
      .field('defaultAccessPolicy', 'deny')
      .field('autoPublish', 'true')
      .attach('file', Buffer.from(sampleDocText, 'utf8'), {
        filename: 'test-rules.txt',
        contentType: 'text/plain',
      })
      .expect(201);

    docId = uploadRes.body.document.id;

    // Grant access only to User A
    await request(app)
      .post('/api/v1/admin/document-permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        documentId: docId,
        userId: userAId,
        effect: 'allow',
      })
      .expect(201);

    // Upload a second restricted document neither user can access
    const restrictedRes = await request(app)
      .post('/api/v1/admin/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Confidential Internal Circular')
      .field('defaultAccessPolicy', 'deny')
      .field('autoPublish', 'true')
      .attach('file', Buffer.from('Secret internal setback exception 999.', 'utf8'), {
        filename: 'secret.txt',
        contentType: 'text/plain',
      })
      .expect(201);

    restrictedDocId = restrictedRes.body.document.id;
  });

  afterAll(async () => {
    await fs.rm(storageDir, { recursive: true, force: true });
  });

  it('strips overlapping boundaries between consecutive RAG chunks', () => {
    const overlap = 'Where the street width exceeds twelve metres, additional offsets apply.';
    const prev = `First sentence of rule. ${overlap}`;
    const next = `${overlap} Second sentence continues cleanly.`;
    const remainder = stripChunkOverlap(prev, next);
    expect(remainder).toBe('Second sentence continues cleanly.');
  });

  it('returns hierarchical index and clean digital content with interleaved tables for authorized user', async () => {
    const indexRes = await request(app)
      .get(`/api/v1/documents/${docId}/index`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);

    expect(indexRes.body.document.id).toBe(docId);
    const titles = (indexRes.body.index as Array<{ title: string }>).map((i) => i.title);
    expect(titles).toContain('CHAPTER I: PRELIMINARY');
    expect(titles).toContain('Rule 1. Short title and commencement');
    expect(titles).toContain('CHAPTER II: SETBACKS AND COVERAGE');
    expect(titles).toContain('Rule 24. Minimum Setbacks for Residential Buildings');
    expect(titles).toContain('Table 1: Minimum Setback Distances (in metres)');

    const contentRes = await request(app)
      .get(`/api/v1/documents/${docId}/content`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);

    const blocks = contentRes.body.blocks as Array<{
      anchorId: string;
      type: string;
      sectionRef: string | null;
      content: string;
      table: { title: string | null; headers: string[]; rows: string[][] } | null;
    }>;

    expect(blocks.length).toBeGreaterThanOrEqual(4);
    expect(contentRes.body.stats.tableCount).toBe(1);

    const tableIdx = blocks.findIndex((b) => b.type === 'table');
    const rule25Idx = blocks.findIndex((b) => b.sectionRef?.includes('Rule 25'));
    expect(tableIdx).toBeGreaterThan(-1);
    expect(rule25Idx).toBeGreaterThan(tableIdx);
    expect(blocks[tableIdx].table?.headers).toEqual([
      'Occupancy',
      'Front Setback',
      'Rear Setback',
    ]);
    expect(blocks[tableIdx].table?.rows[0]).toEqual([
      'Group A1 Residential',
      '3.0 m',
      '1.5 m',
    ]);
  });

  it('searches authorized documents across English, Malayalam, and tables with matching anchors', async () => {
    const res = await request(app)
      .get('/api/v1/documents/search')
      .query({ q: 'Group A1 Residential' })
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);

    expect(res.body.totalMatches).toBeGreaterThan(0);
    const firstHit = res.body.results[0];
    expect(firstHit.documentId).toBe(docId);
    expect(firstHit.matchKind).toBe('table');
    expect(firstHit.anchorId).toBeTruthy();

    // Malayalam search
    const mlRes = await request(app)
      .get('/api/v1/documents/search')
      .query({ q: 'കെട്ടിട നിർമ്മാണ' })
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);
    expect(mlRes.body.totalMatches).toBeGreaterThan(0);

    // Must never return hits from restricted documents
    const secretRes = await request(app)
      .get('/api/v1/documents/search')
      .query({ q: 'exception 999' })
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(200);
    expect(secretRes.body.totalMatches).toBe(0);

    // Missing query returns 400
    await request(app)
      .get('/api/v1/documents/search')
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(400);
  });

  it('enforces document access permissions on /index, /content, and /search', async () => {
    await request(app)
      .get(`/api/v1/documents/${docId}/index`)
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/documents/${docId}/content`)
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(403);

    await request(app)
      .get(`/api/v1/documents/${restrictedDocId}/content`)
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);

    const searchB = await request(app)
      .get('/api/v1/documents/search')
      .query({ q: 'Residential' })
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(200);
    expect(searchB.body.totalMatches).toBe(0);
  });
});

