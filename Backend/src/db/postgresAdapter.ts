import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import type {
  AffectedProvision,
  AIModel,
  AIProvider,
  AuditLog,
  ChatMessage,
  ChatSession,
  Document,
  DocumentCategory,
  DocumentChunk,
  DocumentEmbedding,
  DocumentFile,
  DocumentPermission,
  DocumentProcessingJob,
  DocumentTable,
  DocumentVersion,
  IDatabaseAdapter,
  InstrumentApplicability,
  InstrumentRelationship,
  InstrumentType,
  MessageFeedback,
  MessageSource,
  RegulatoryInstrument,
  RegulatorySeries,
  RetrievedChunk,
  Role,
  SystemSetting,
  UsageRecord,
  User,
  UserRoleName,
  UserSession,
} from '../types/domain.js';

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function toDateOnly(val: unknown): string | null {
  if (val == null) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function mapUser(r: Record<string, unknown>): User {
  return {
    id: String(r.id),
    email: String(r.email),
    passwordHash: String(r.password_hash),
    fullName: String(r.full_name),
    status: r.status as User['status'],
    usageLimitTokens: r.usage_limit_tokens != null ? Number(r.usage_limit_tokens) : null,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapSession(r: Record<string, unknown>): UserSession {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    refreshTokenHash: String(r.refresh_token_hash),
    expiresAt: toIso(r.expires_at),
    revokedAt: r.revoked_at ? toIso(r.revoked_at) : null,
    replacedBySessionId: r.replaced_by_session_id ? String(r.replaced_by_session_id) : null,
    userAgent: r.user_agent ? String(r.user_agent) : null,
    ipAddress: r.ip_address ? String(r.ip_address) : null,
    createdAt: toIso(r.created_at),
  };
}

function mapDocument(r: Record<string, unknown>): Document {
  return {
    id: String(r.id),
    categoryId: r.category_id ? String(r.category_id) : null,
    title: String(r.title),
    referenceNumber: r.reference_number ? String(r.reference_number) : null,
    issuingAuthority: r.issuing_authority ? String(r.issuing_authority) : null,
    language: r.language as Document['language'],
    status: r.status as Document['status'],
    defaultAccessPolicy: r.default_access_policy as Document['defaultAccessPolicy'],
    isPlatformWide: Boolean(r.is_platform_wide),
    createdBy: r.created_by ? String(r.created_by) : null,
    publishedAt: r.published_at ? toIso(r.published_at) : null,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapDocumentVersion(r: Record<string, unknown>): DocumentVersion {
  return {
    id: String(r.id),
    documentId: String(r.document_id),
    versionNumber: String(r.version_number),
    publicationDate: toDateOnly(r.publication_date),
    effectiveFrom: toDateOnly(r.effective_from),
    effectiveTo: toDateOnly(r.effective_to),
    supersessionDate: toDateOnly(r.supersession_date),
    status: r.status as DocumentVersion['status'],
    notes: r.notes ? String(r.notes) : null,
    approvedBy: r.approved_by ? String(r.approved_by) : null,
    approvedAt: r.approved_at ? toIso(r.approved_at) : null,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapChunk(r: Record<string, unknown>): DocumentChunk {
  return {
    id: String(r.id),
    documentId: String(r.document_id),
    documentVersionId: String(r.document_version_id),
    instrumentId: r.instrument_id ? String(r.instrument_id) : null,
    chunkIndex: Number(r.chunk_index),
    content: String(r.content),
    contentMalayalam: r.content_malayalam ? String(r.content_malayalam) : null,
    chapterRef: r.chapter_ref ? String(r.chapter_ref) : null,
    sectionRef: r.section_ref ? String(r.section_ref) : null,
    subsectionRef: r.subsection_ref ? String(r.subsection_ref) : null,
    clauseRef: r.clause_ref ? String(r.clause_ref) : null,
    pageStart: Number(r.page_start),
    pageEnd: Number(r.page_end),
    language: r.language as DocumentChunk['language'],
    isTable: Boolean(r.is_table),
    tableId: r.table_id ? String(r.table_id) : null,
    tokenCount: Number(r.token_count ?? 0),
    qualityScore: r.quality_score != null ? Number(r.quality_score) : null,
    metadata: (r.metadata as Record<string, unknown>) ?? {},
    createdAt: toIso(r.created_at),
  };
}

function mapInstrument(r: Record<string, unknown>): RegulatoryInstrument {
  return {
    id: String(r.id),
    seriesId: r.series_id ? String(r.series_id) : null,
    documentId: String(r.document_id),
    documentVersionId: r.document_version_id ? String(r.document_version_id) : null,
    instrumentType: r.instrument_type as InstrumentType,
    title: String(r.title),
    referenceNumber: r.reference_number ? String(r.reference_number) : null,
    issuingAuthority: r.issuing_authority ? String(r.issuing_authority) : null,
    publicationDate: toDateOnly(r.publication_date),
    effectiveFrom: toDateOnly(r.effective_from),
    effectiveTo: toDateOnly(r.effective_to),
    supersessionDate: toDateOnly(r.supersession_date),
    jurisdiction: r.jurisdiction ? String(r.jurisdiction) : null,
    applicabilityNotes: r.applicability_notes ? String(r.applicability_notes) : null,
    reviewStatus: r.review_status as RegulatoryInstrument['reviewStatus'],
    approvedBy: r.approved_by ? String(r.approved_by) : null,
    approvedAt: r.approved_at ? toIso(r.approved_at) : null,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapJob(r: Record<string, unknown>): DocumentProcessingJob {
  return {
    id: String(r.id),
    documentId: String(r.document_id),
    documentVersionId: String(r.document_version_id),
    documentFileId: String(r.document_file_id),
    status: r.status as DocumentProcessingJob['status'],
    progress: Number(r.progress),
    ocrEngine: r.ocr_engine ? String(r.ocr_engine) : null,
    ocrConfidence: r.ocr_confidence != null ? Number(r.ocr_confidence) : null,
    qualityFlags: Array.isArray(r.quality_flags) ? (r.quality_flags as string[]) : [],
    errorMessage: r.error_message ? String(r.error_message) : null,
    startedAt: r.started_at ? toIso(r.started_at) : null,
    completedAt: r.completed_at ? toIso(r.completed_at) : null,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

export class PostgresDatabaseAdapter implements IDatabaseAdapter {
  public readonly mode = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string, maxPool = 20) {
    this.pool = new Pool({ connectionString, max: maxPool });
  }

  async init(): Promise<void> {
    await this.runMigrations();
  }

  async runMigrations(): Promise<void> {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const migrationsDir = path.join(__dirname, 'migrations');
    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      await this.pool.query(sql);
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  // Users
  async createUser(
    input: Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<User> {
    const res = await this.pool.query(
      `INSERT INTO users (id, email, password_hash, full_name, status, usage_limit_tokens)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6)
       RETURNING *`,
      [input.id ?? null, input.email.toLowerCase(), input.passwordHash, input.fullName, input.status, input.usageLimitTokens]
    );
    return mapUser(res.rows[0]);
  }

  async getUserById(id: string): Promise<User | null> {
    const res = await this.pool.query(`SELECT * FROM users WHERE id = $1`, [id]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const res = await this.pool.query(`SELECT * FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  }

  async listUsers(): Promise<User[]> {
    const res = await this.pool.query(`SELECT * FROM users ORDER BY created_at DESC`);
    return res.rows.map(mapUser);
  }

  async updateUser(
    id: string,
    patch: Partial<Pick<User, 'fullName' | 'status' | 'passwordHash' | 'usageLimitTokens'>>
  ): Promise<User | null> {
    const current = await this.getUserById(id);
    if (!current) return null;
    const res = await this.pool.query(
      `UPDATE users SET full_name = $2, status = $3, password_hash = $4, usage_limit_tokens = $5, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [
        id,
        patch.fullName ?? current.fullName,
        patch.status ?? current.status,
        patch.passwordHash ?? current.passwordHash,
        patch.usageLimitTokens !== undefined ? patch.usageLimitTokens : current.usageLimitTokens,
      ]
    );
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  }

  // Roles
  async ensureRole(name: UserRoleName, description?: string): Promise<Role> {
    const res = await this.pool.query(
      `INSERT INTO roles (name, description) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING *`,
      [name, description ?? null]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: r.name as UserRoleName,
      description: r.description ? String(r.description) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async assignRole(userId: string, roleName: UserRoleName, assignedBy?: string | null): Promise<void> {
    const role = await this.ensureRole(roleName);
    await this.pool.query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [userId, role.id, assignedBy ?? null]
    );
  }

  async getUserRoles(userId: string): Promise<UserRoleName[]> {
    const res = await this.pool.query(
      `SELECT r.name FROM roles r INNER JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = $1`,
      [userId]
    );
    return res.rows.map((r) => r.name as UserRoleName);
  }

  // Sessions
  async createUserSession(
    input: Omit<UserSession, 'id' | 'createdAt'> & { id?: string }
  ): Promise<UserSession> {
    const res = await this.pool.query(
      `INSERT INTO user_sessions (id, user_id, refresh_token_hash, expires_at, revoked_at, replaced_by_session_id, user_agent, ip_address)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.id ?? null,
        input.userId,
        input.refreshTokenHash,
        input.expiresAt,
        input.revokedAt,
        input.replacedBySessionId,
        input.userAgent,
        input.ipAddress,
      ]
    );
    return mapSession(res.rows[0]);
  }

  async getUserSessionById(id: string): Promise<UserSession | null> {
    const res = await this.pool.query(`SELECT * FROM user_sessions WHERE id = $1`, [id]);
    return res.rows[0] ? mapSession(res.rows[0]) : null;
  }

  async getUserSessionByRefreshHash(refreshTokenHash: string): Promise<UserSession | null> {
    const res = await this.pool.query(`SELECT * FROM user_sessions WHERE refresh_token_hash = $1`, [
      refreshTokenHash,
    ]);
    return res.rows[0] ? mapSession(res.rows[0]) : null;
  }

  async revokeUserSession(id: string, replacedBySessionId?: string | null): Promise<void> {
    await this.pool.query(
      `UPDATE user_sessions SET revoked_at = NOW(), replaced_by_session_id = COALESCE($2, replaced_by_session_id) WHERE id = $1`,
      [id, replacedBySessionId ?? null]
    );
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.pool.query(
      `UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );
  }

  // Categories & Documents
  async createDocumentCategory(
    input: Omit<DocumentCategory, 'id' | 'createdAt'> & { id?: string }
  ): Promise<DocumentCategory> {
    const res = await this.pool.query(
      `INSERT INTO document_categories (id, name, slug, description)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4)
       RETURNING *`,
      [input.id ?? null, input.name, input.slug, input.description]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      description: r.description ? String(r.description) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listDocumentCategories(): Promise<DocumentCategory[]> {
    const res = await this.pool.query(`SELECT * FROM document_categories ORDER BY name`);
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      description: r.description ? String(r.description) : null,
      createdAt: toIso(r.created_at),
    }));
  }

  async createDocument(
    input: Omit<Document, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<Document> {
    const res = await this.pool.query(
      `INSERT INTO documents (id, category_id, title, reference_number, issuing_authority, language, status, default_access_policy, is_platform_wide, created_by, published_at)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        input.id ?? null,
        input.categoryId,
        input.title,
        input.referenceNumber,
        input.issuingAuthority,
        input.language,
        input.status,
        input.defaultAccessPolicy,
        input.isPlatformWide,
        input.createdBy,
        input.publishedAt,
      ]
    );
    return mapDocument(res.rows[0]);
  }

  async getDocumentById(id: string): Promise<Document | null> {
    const res = await this.pool.query(`SELECT * FROM documents WHERE id = $1`, [id]);
    return res.rows[0] ? mapDocument(res.rows[0]) : null;
  }

  async listDocuments(): Promise<Document[]> {
    const res = await this.pool.query(`SELECT * FROM documents ORDER BY created_at DESC`);
    return res.rows.map(mapDocument);
  }

  async updateDocument(
    id: string,
    patch: Partial<Omit<Document, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<Document | null> {
    const cur = await this.getDocumentById(id);
    if (!cur) return null;
    const res = await this.pool.query(
      `UPDATE documents SET category_id=$2, title=$3, reference_number=$4, issuing_authority=$5, language=$6, status=$7, default_access_policy=$8, is_platform_wide=$9, published_at=$10, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [
        id,
        patch.categoryId !== undefined ? patch.categoryId : cur.categoryId,
        patch.title ?? cur.title,
        patch.referenceNumber !== undefined ? patch.referenceNumber : cur.referenceNumber,
        patch.issuingAuthority !== undefined ? patch.issuingAuthority : cur.issuingAuthority,
        patch.language ?? cur.language,
        patch.status ?? cur.status,
        patch.defaultAccessPolicy ?? cur.defaultAccessPolicy,
        patch.isPlatformWide ?? cur.isPlatformWide,
        patch.publishedAt !== undefined ? patch.publishedAt : cur.publishedAt,
      ]
    );
    return res.rows[0] ? mapDocument(res.rows[0]) : null;
  }

  // Versions & Files
  async createDocumentVersion(
    input: Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentVersion> {
    const res = await this.pool.query(
      `INSERT INTO document_versions (id, document_id, version_number, publication_date, effective_from, effective_to, supersession_date, status, notes, approved_by, approved_at)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        input.id ?? null,
        input.documentId,
        input.versionNumber,
        input.publicationDate,
        input.effectiveFrom,
        input.effectiveTo,
        input.supersessionDate,
        input.status,
        input.notes,
        input.approvedBy,
        input.approvedAt,
      ]
    );
    return mapDocumentVersion(res.rows[0]);
  }

  async getDocumentVersionById(id: string): Promise<DocumentVersion | null> {
    const res = await this.pool.query(`SELECT * FROM document_versions WHERE id = $1`, [id]);
    return res.rows[0] ? mapDocumentVersion(res.rows[0]) : null;
  }

  async listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
    const res = await this.pool.query(
      `SELECT * FROM document_versions WHERE document_id = $1 ORDER BY created_at DESC`,
      [documentId]
    );
    return res.rows.map(mapDocumentVersion);
  }

  async updateDocumentVersion(
    id: string,
    patch: Partial<Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<DocumentVersion | null> {
    const cur = await this.getDocumentVersionById(id);
    if (!cur) return null;
    const res = await this.pool.query(
      `UPDATE document_versions SET version_number=$2, publication_date=$3, effective_from=$4, effective_to=$5, supersession_date=$6, status=$7, notes=$8, approved_by=$9, approved_at=$10, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [
        id,
        patch.versionNumber ?? cur.versionNumber,
        patch.publicationDate !== undefined ? patch.publicationDate : cur.publicationDate,
        patch.effectiveFrom !== undefined ? patch.effectiveFrom : cur.effectiveFrom,
        patch.effectiveTo !== undefined ? patch.effectiveTo : cur.effectiveTo,
        patch.supersessionDate !== undefined ? patch.supersessionDate : cur.supersessionDate,
        patch.status ?? cur.status,
        patch.notes !== undefined ? patch.notes : cur.notes,
        patch.approvedBy !== undefined ? patch.approvedBy : cur.approvedBy,
        patch.approvedAt !== undefined ? patch.approvedAt : cur.approvedAt,
      ]
    );
    return res.rows[0] ? mapDocumentVersion(res.rows[0]) : null;
  }

  async createDocumentFile(
    input: Omit<DocumentFile, 'id' | 'createdAt'> & { id?: string }
  ): Promise<DocumentFile> {
    const res = await this.pool.query(
      `INSERT INTO document_files (id, document_version_id, storage_key, original_filename, mime_type, size_bytes, sha256_checksum, page_count)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.id ?? null,
        input.documentVersionId,
        input.storageKey,
        input.originalFilename,
        input.mimeType,
        input.sizeBytes,
        input.sha256Checksum,
        input.pageCount,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      documentVersionId: String(r.document_version_id),
      storageKey: String(r.storage_key),
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      sha256Checksum: r.sha256_checksum ? String(r.sha256_checksum) : null,
      pageCount: r.page_count != null ? Number(r.page_count) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async getDocumentFileById(id: string): Promise<DocumentFile | null> {
    const res = await this.pool.query(`SELECT * FROM document_files WHERE id = $1`, [id]);
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: String(r.id),
      documentVersionId: String(r.document_version_id),
      storageKey: String(r.storage_key),
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      sha256Checksum: r.sha256_checksum ? String(r.sha256_checksum) : null,
      pageCount: r.page_count != null ? Number(r.page_count) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listDocumentFilesByVersion(documentVersionId: string): Promise<DocumentFile[]> {
    const res = await this.pool.query(`SELECT * FROM document_files WHERE document_version_id = $1`, [
      documentVersionId,
    ]);
    return res.rows.map((r) => ({
      id: String(r.id),
      documentVersionId: String(r.document_version_id),
      storageKey: String(r.storage_key),
      originalFilename: String(r.original_filename),
      mimeType: String(r.mime_type),
      sizeBytes: Number(r.size_bytes),
      sha256Checksum: r.sha256_checksum ? String(r.sha256_checksum) : null,
      pageCount: r.page_count != null ? Number(r.page_count) : null,
      createdAt: toIso(r.created_at),
    }));
  }

  // Chunks, Tables, Embeddings, Jobs
  async insertDocumentChunks(
    chunks: Array<Omit<DocumentChunk, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentChunk[]> {
    const inserted: DocumentChunk[] = [];
    for (const c of chunks) {
      const res = await this.pool.query(
        `INSERT INTO document_chunks (id, document_id, document_version_id, instrument_id, chunk_index, content, content_malayalam, chapter_ref, section_ref, subsection_ref, clause_ref, page_start, page_end, language, is_table, table_id, token_count, quality_score, metadata)
         VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19::jsonb)
         RETURNING *`,
        [
          c.id ?? null,
          c.documentId,
          c.documentVersionId,
          c.instrumentId,
          c.chunkIndex,
          c.content,
          c.contentMalayalam,
          c.chapterRef,
          c.sectionRef,
          c.subsectionRef,
          c.clauseRef,
          c.pageStart,
          c.pageEnd,
          c.language,
          c.isTable,
          c.tableId,
          c.tokenCount,
          c.qualityScore,
          JSON.stringify(c.metadata ?? {}),
        ]
      );
      inserted.push(mapChunk(res.rows[0]));
    }
    return inserted;
  }

  async listDocumentChunksByDocument(documentId: string): Promise<DocumentChunk[]> {
    const res = await this.pool.query(
      `SELECT * FROM document_chunks WHERE document_id = $1 ORDER BY chunk_index ASC`,
      [documentId]
    );
    return res.rows.map(mapChunk);
  }

  async listDocumentChunksByVersion(documentVersionId: string): Promise<DocumentChunk[]> {
    const res = await this.pool.query(
      `SELECT * FROM document_chunks WHERE document_version_id = $1 ORDER BY chunk_index ASC`,
      [documentVersionId]
    );
    return res.rows.map(mapChunk);
  }

  async deleteDocumentChunksByVersion(documentVersionId: string): Promise<void> {
    await this.pool.query(`DELETE FROM document_chunks WHERE document_version_id = $1`, [
      documentVersionId,
    ]);
  }

  async insertDocumentTables(
    tables: Array<Omit<DocumentTable, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentTable[]> {
    const inserted: DocumentTable[] = [];
    for (const t of tables) {
      const res = await this.pool.query(
        `INSERT INTO document_tables (id, document_id, document_version_id, table_index, title, section_ref, page_number, headers, rows, units, footnotes, markdown_representation)
         VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12)
         RETURNING *`,
        [
          t.id ?? null,
          t.documentId,
          t.documentVersionId,
          t.tableIndex,
          t.title,
          t.sectionRef,
          t.pageNumber,
          JSON.stringify(t.headers),
          JSON.stringify(t.rows),
          t.units,
          t.footnotes,
          t.markdownRepresentation,
        ]
      );
      const r = res.rows[0];
      inserted.push({
        id: String(r.id),
        documentId: String(r.document_id),
        documentVersionId: String(r.document_version_id),
        tableIndex: Number(r.table_index),
        title: r.title ? String(r.title) : null,
        sectionRef: r.section_ref ? String(r.section_ref) : null,
        pageNumber: Number(r.page_number),
        headers: (r.headers as string[]) ?? [],
        rows: (r.rows as string[][]) ?? [],
        units: r.units ? String(r.units) : null,
        footnotes: r.footnotes ? String(r.footnotes) : null,
        markdownRepresentation: String(r.markdown_representation),
        createdAt: toIso(r.created_at),
      });
    }
    return inserted;
  }

  async listDocumentTablesByVersion(documentVersionId: string): Promise<DocumentTable[]> {
    const res = await this.pool.query(
      `SELECT * FROM document_tables WHERE document_version_id = $1 ORDER BY table_index ASC`,
      [documentVersionId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      documentId: String(r.document_id),
      documentVersionId: String(r.document_version_id),
      tableIndex: Number(r.table_index),
      title: r.title ? String(r.title) : null,
      sectionRef: r.section_ref ? String(r.section_ref) : null,
      pageNumber: Number(r.page_number),
      headers: (r.headers as string[]) ?? [],
      rows: (r.rows as string[][]) ?? [],
      units: r.units ? String(r.units) : null,
      footnotes: r.footnotes ? String(r.footnotes) : null,
      markdownRepresentation: String(r.markdown_representation),
      createdAt: toIso(r.created_at),
    }));
  }

  async deleteDocumentTablesByVersion(documentVersionId: string): Promise<void> {
    await this.pool.query(`DELETE FROM document_tables WHERE document_version_id = $1`, [
      documentVersionId,
    ]);
  }

  private toPgVectorLiteral(vec: number[], targetDim = 1536): string {
    if (vec.length === targetDim) return `[${vec.join(',')}]`;
    const normalized = new Array<number>(targetDim).fill(0);
    const limit = Math.min(vec.length, targetDim);
    for (let i = 0; i < limit; i++) {
      normalized[i] = vec[i];
    }
    return `[${normalized.join(',')}]`;
  }

  async insertDocumentEmbeddings(
    embeddings: Array<Omit<DocumentEmbedding, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentEmbedding[]> {
    const inserted: DocumentEmbedding[] = [];
    for (const e of embeddings) {
      const vecLiteral = this.toPgVectorLiteral(e.embedding);
      const res = await this.pool.query(
        `INSERT INTO document_embeddings (id, chunk_id, model_name, dimensions, embedding)
         VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5::vector)
         ON CONFLICT (chunk_id) DO UPDATE SET embedding = EXCLUDED.embedding, model_name = EXCLUDED.model_name
         RETURNING id, chunk_id, model_name, dimensions, created_at`,
        [e.id ?? null, e.chunkId, e.modelName, e.dimensions, vecLiteral]
      );
      const r = res.rows[0];
      inserted.push({
        id: String(r.id),
        chunkId: String(r.chunk_id),
        modelName: String(r.model_name),
        dimensions: Number(r.dimensions),
        embedding: e.embedding,
        createdAt: toIso(r.created_at),
      });
    }
    return inserted;
  }

  async getEmbeddingsByChunkIds(chunkIds: string[]): Promise<DocumentEmbedding[]> {
    if (chunkIds.length === 0) return [];
    const res = await this.pool.query(
      `SELECT id, chunk_id, model_name, dimensions, embedding::text AS embedding_text, created_at
       FROM document_embeddings WHERE chunk_id = ANY($1::uuid[])`,
      [chunkIds]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      chunkId: String(r.chunk_id),
      modelName: String(r.model_name),
      dimensions: Number(r.dimensions),
      embedding: String(r.embedding_text)
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map(Number),
      createdAt: toIso(r.created_at),
    }));
  }

  async createProcessingJob(
    input: Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentProcessingJob> {
    const res = await this.pool.query(
      `INSERT INTO document_processing_jobs (id, document_id, document_version_id, document_file_id, status, progress, ocr_engine, ocr_confidence, quality_flags, error_message, started_at, completed_at)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12)
       RETURNING *`,
      [
        input.id ?? null,
        input.documentId,
        input.documentVersionId,
        input.documentFileId,
        input.status,
        input.progress,
        input.ocrEngine,
        input.ocrConfidence,
        JSON.stringify(input.qualityFlags ?? []),
        input.errorMessage,
        input.startedAt,
        input.completedAt,
      ]
    );
    return mapJob(res.rows[0]);
  }

  async getProcessingJobById(id: string): Promise<DocumentProcessingJob | null> {
    const res = await this.pool.query(`SELECT * FROM document_processing_jobs WHERE id = $1`, [id]);
    return res.rows[0] ? mapJob(res.rows[0]) : null;
  }

  async listProcessingJobs(documentId?: string): Promise<DocumentProcessingJob[]> {
    const res = documentId
      ? await this.pool.query(
          `SELECT * FROM document_processing_jobs WHERE document_id = $1 ORDER BY created_at DESC`,
          [documentId]
        )
      : await this.pool.query(`SELECT * FROM document_processing_jobs ORDER BY created_at DESC`);
    return res.rows.map(mapJob);
  }

  async updateProcessingJob(
    id: string,
    patch: Partial<Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<DocumentProcessingJob | null> {
    const cur = await this.getProcessingJobById(id);
    if (!cur) return null;
    const res = await this.pool.query(
      `UPDATE document_processing_jobs SET status=$2, progress=$3, ocr_engine=$4, ocr_confidence=$5, quality_flags=$6::jsonb, error_message=$7, started_at=$8, completed_at=$9, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [
        id,
        patch.status ?? cur.status,
        patch.progress ?? cur.progress,
        patch.ocrEngine !== undefined ? patch.ocrEngine : cur.ocrEngine,
        patch.ocrConfidence !== undefined ? patch.ocrConfidence : cur.ocrConfidence,
        JSON.stringify(patch.qualityFlags ?? cur.qualityFlags),
        patch.errorMessage !== undefined ? patch.errorMessage : cur.errorMessage,
        patch.startedAt !== undefined ? patch.startedAt : cur.startedAt,
        patch.completedAt !== undefined ? patch.completedAt : cur.completedAt,
      ]
    );
    return res.rows[0] ? mapJob(res.rows[0]) : null;
  }

  // Permissions
  async upsertDocumentPermission(
    input: Omit<DocumentPermission, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentPermission> {
    const res = await this.pool.query(
      `INSERT INTO document_permissions (id, document_id, user_id, effect, is_global_platform_wide, granted_by, reason, expires_at)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (document_id, user_id) DO UPDATE
       SET effect = EXCLUDED.effect, is_global_platform_wide = EXCLUDED.is_global_platform_wide,
           granted_by = EXCLUDED.granted_by, reason = EXCLUDED.reason, expires_at = EXCLUDED.expires_at, updated_at = NOW()
       RETURNING *`,
      [
        input.id ?? null,
        input.documentId,
        input.userId,
        input.effect,
        input.isGlobalPlatformWide,
        input.grantedBy,
        input.reason,
        input.expiresAt,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      documentId: String(r.document_id),
      userId: r.user_id ? String(r.user_id) : null,
      effect: r.effect as DocumentPermission['effect'],
      isGlobalPlatformWide: Boolean(r.is_global_platform_wide),
      grantedBy: r.granted_by ? String(r.granted_by) : null,
      reason: r.reason ? String(r.reason) : null,
      expiresAt: r.expires_at ? toIso(r.expires_at) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  async listDocumentPermissions(filter?: {
    documentId?: string;
    userId?: string;
  }): Promise<DocumentPermission[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.documentId) {
      params.push(filter.documentId);
      clauses.push(`document_id = $${params.length}`);
    }
    if (filter?.userId) {
      params.push(filter.userId);
      clauses.push(`user_id = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(`SELECT * FROM document_permissions ${where}`, params);
    return res.rows.map((r) => ({
      id: String(r.id),
      documentId: String(r.document_id),
      userId: r.user_id ? String(r.user_id) : null,
      effect: r.effect as DocumentPermission['effect'],
      isGlobalPlatformWide: Boolean(r.is_global_platform_wide),
      grantedBy: r.granted_by ? String(r.granted_by) : null,
      reason: r.reason ? String(r.reason) : null,
      expiresAt: r.expires_at ? toIso(r.expires_at) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));
  }

  async deleteDocumentPermission(id: string): Promise<void> {
    await this.pool.query(`DELETE FROM document_permissions WHERE id = $1`, [id]);
  }

  async isDocumentAuthorizedForUser(userId: string, documentId: string): Promise<boolean> {
    const doc = await this.getDocumentById(documentId);
    if (!doc || doc.status === 'archived') return false;
    const res = await this.pool.query(
      `SELECT effect, user_id, is_global_platform_wide
       FROM document_permissions
       WHERE document_id = $1 AND (expires_at IS NULL OR expires_at > NOW())`,
      [documentId]
    );
    const userPerm = res.rows.find((r) => r.user_id === userId && !r.is_global_platform_wide);
    if (userPerm) return userPerm.effect === 'allow';
    const globalPerm = res.rows.find((r) => r.is_global_platform_wide);
    if (globalPerm) return globalPerm.effect === 'allow';
    if (doc.isPlatformWide) return true;
    return doc.defaultAccessPolicy === 'allow';
  }

  async getAuthorizedDocumentIds(userId: string): Promise<string[]> {
    const docs = await this.listDocuments();
    const allowed: string[] = [];
    for (const d of docs) {
      if (await this.isDocumentAuthorizedForUser(userId, d.id)) {
        allowed.push(d.id);
      }
    }
    return allowed;
  }

  // Regulatory
  async createRegulatorySeries(
    input: Omit<RegulatorySeries, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<RegulatorySeries> {
    const res = await this.pool.query(
      `INSERT INTO regulatory_series (id, name, code, jurisdiction, description)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5)
       RETURNING *`,
      [input.id ?? null, input.name, input.code, input.jurisdiction, input.description]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      code: String(r.code),
      jurisdiction: r.jurisdiction ? String(r.jurisdiction) : null,
      description: r.description ? String(r.description) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  async listRegulatorySeries(): Promise<RegulatorySeries[]> {
    const res = await this.pool.query(`SELECT * FROM regulatory_series ORDER BY name`);
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      code: String(r.code),
      jurisdiction: r.jurisdiction ? String(r.jurisdiction) : null,
      description: r.description ? String(r.description) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));
  }

  async createRegulatoryInstrument(
    input: Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<RegulatoryInstrument> {
    const res = await this.pool.query(
      `INSERT INTO regulatory_instruments (id, series_id, document_id, document_version_id, instrument_type, title, reference_number, issuing_authority, publication_date, effective_from, effective_to, supersession_date, jurisdiction, applicability_notes, review_status, approved_by, approved_at)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING *`,
      [
        input.id ?? null,
        input.seriesId,
        input.documentId,
        input.documentVersionId,
        input.instrumentType,
        input.title,
        input.referenceNumber,
        input.issuingAuthority,
        input.publicationDate,
        input.effectiveFrom,
        input.effectiveTo,
        input.supersessionDate,
        input.jurisdiction,
        input.applicabilityNotes,
        input.reviewStatus,
        input.approvedBy,
        input.approvedAt,
      ]
    );
    return mapInstrument(res.rows[0]);
  }

  async getRegulatoryInstrumentById(id: string): Promise<RegulatoryInstrument | null> {
    const res = await this.pool.query(`SELECT * FROM regulatory_instruments WHERE id = $1`, [id]);
    return res.rows[0] ? mapInstrument(res.rows[0]) : null;
  }

  async listRegulatoryInstruments(filter?: {
    seriesId?: string;
    documentId?: string;
    instrumentType?: InstrumentType;
  }): Promise<RegulatoryInstrument[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.seriesId) {
      params.push(filter.seriesId);
      clauses.push(`series_id = $${params.length}`);
    }
    if (filter?.documentId) {
      params.push(filter.documentId);
      clauses.push(`document_id = $${params.length}`);
    }
    if (filter?.instrumentType) {
      params.push(filter.instrumentType);
      clauses.push(`instrument_type = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT * FROM regulatory_instruments ${where} ORDER BY publication_date ASC NULLS LAST`,
      params
    );
    return res.rows.map(mapInstrument);
  }

  async updateRegulatoryInstrument(
    id: string,
    patch: Partial<Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<RegulatoryInstrument | null> {
    const cur = await this.getRegulatoryInstrumentById(id);
    if (!cur) return null;
    const res = await this.pool.query(
      `UPDATE regulatory_instruments SET series_id=$2, document_version_id=$3, title=$4, effective_from=$5, effective_to=$6, supersession_date=$7, review_status=$8, approved_by=$9, approved_at=$10, updated_at=NOW()
       WHERE id=$1 RETURNING *`,
      [
        id,
        patch.seriesId !== undefined ? patch.seriesId : cur.seriesId,
        patch.documentVersionId !== undefined ? patch.documentVersionId : cur.documentVersionId,
        patch.title ?? cur.title,
        patch.effectiveFrom !== undefined ? patch.effectiveFrom : cur.effectiveFrom,
        patch.effectiveTo !== undefined ? patch.effectiveTo : cur.effectiveTo,
        patch.supersessionDate !== undefined ? patch.supersessionDate : cur.supersessionDate,
        patch.reviewStatus ?? cur.reviewStatus,
        patch.approvedBy !== undefined ? patch.approvedBy : cur.approvedBy,
        patch.approvedAt !== undefined ? patch.approvedAt : cur.approvedAt,
      ]
    );
    return res.rows[0] ? mapInstrument(res.rows[0]) : null;
  }

  async createInstrumentRelationship(
    input: Omit<InstrumentRelationship, 'id' | 'createdAt'> & { id?: string }
  ): Promise<InstrumentRelationship> {
    const res = await this.pool.query(
      `INSERT INTO instrument_relationships (id, source_instrument_id, target_instrument_id, relationship_type, description, effective_from, effective_to, created_by)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.id ?? null,
        input.sourceInstrumentId,
        input.targetInstrumentId,
        input.relationshipType,
        input.description,
        input.effectiveFrom,
        input.effectiveTo,
        input.createdBy,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      sourceInstrumentId: String(r.source_instrument_id),
      targetInstrumentId: String(r.target_instrument_id),
      relationshipType: r.relationship_type as InstrumentRelationship['relationshipType'],
      description: r.description ? String(r.description) : null,
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listInstrumentRelationships(instrumentId?: string): Promise<InstrumentRelationship[]> {
    const res = instrumentId
      ? await this.pool.query(
          `SELECT * FROM instrument_relationships WHERE source_instrument_id = $1 OR target_instrument_id = $1`,
          [instrumentId]
        )
      : await this.pool.query(`SELECT * FROM instrument_relationships`);
    return res.rows.map((r) => ({
      id: String(r.id),
      sourceInstrumentId: String(r.source_instrument_id),
      targetInstrumentId: String(r.target_instrument_id),
      relationshipType: r.relationship_type as InstrumentRelationship['relationshipType'],
      description: r.description ? String(r.description) : null,
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdBy: r.created_by ? String(r.created_by) : null,
      createdAt: toIso(r.created_at),
    }));
  }

  async createInstrumentApplicability(
    input: Omit<InstrumentApplicability, 'id' | 'createdAt'> & { id?: string }
  ): Promise<InstrumentApplicability> {
    const res = await this.pool.query(
      `INSERT INTO instrument_applicability (id, instrument_id, category, jurisdiction, condition_text, effective_from, effective_to)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        input.id ?? null,
        input.instrumentId,
        input.category,
        input.jurisdiction,
        input.conditionText,
        input.effectiveFrom,
        input.effectiveTo,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      instrumentId: String(r.instrument_id),
      category: r.category ? String(r.category) : null,
      jurisdiction: r.jurisdiction ? String(r.jurisdiction) : null,
      conditionText: String(r.condition_text),
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdAt: toIso(r.created_at),
    };
  }

  async listInstrumentApplicability(instrumentId: string): Promise<InstrumentApplicability[]> {
    const res = await this.pool.query(
      `SELECT * FROM instrument_applicability WHERE instrument_id = $1`,
      [instrumentId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      instrumentId: String(r.instrument_id),
      category: r.category ? String(r.category) : null,
      jurisdiction: r.jurisdiction ? String(r.jurisdiction) : null,
      conditionText: String(r.condition_text),
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdAt: toIso(r.created_at),
    }));
  }

  async createAffectedProvision(
    input: Omit<AffectedProvision, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AffectedProvision> {
    const res = await this.pool.query(
      `INSERT INTO affected_provisions (id, amendment_instrument_id, target_instrument_id, chapter_ref, section_ref, clause_ref, table_ref, operation, summary, effective_from, effective_to)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        input.id ?? null,
        input.amendmentInstrumentId,
        input.targetInstrumentId,
        input.chapterRef,
        input.sectionRef,
        input.clauseRef,
        input.tableRef,
        input.operation,
        input.summary,
        input.effectiveFrom,
        input.effectiveTo,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      amendmentInstrumentId: String(r.amendment_instrument_id),
      targetInstrumentId: String(r.target_instrument_id),
      chapterRef: r.chapter_ref ? String(r.chapter_ref) : null,
      sectionRef: r.section_ref ? String(r.section_ref) : null,
      clauseRef: r.clause_ref ? String(r.clause_ref) : null,
      tableRef: r.table_ref ? String(r.table_ref) : null,
      operation: r.operation as AffectedProvision['operation'],
      summary: r.summary ? String(r.summary) : null,
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdAt: toIso(r.created_at),
    };
  }

  async listAffectedProvisions(filter?: {
    amendmentInstrumentId?: string;
    targetInstrumentId?: string;
  }): Promise<AffectedProvision[]> {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (filter?.amendmentInstrumentId) {
      params.push(filter.amendmentInstrumentId);
      clauses.push(`amendment_instrument_id = $${params.length}`);
    }
    if (filter?.targetInstrumentId) {
      params.push(filter.targetInstrumentId);
      clauses.push(`target_instrument_id = $${params.length}`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const res = await this.pool.query(`SELECT * FROM affected_provisions ${where}`, params);
    return res.rows.map((r) => ({
      id: String(r.id),
      amendmentInstrumentId: String(r.amendment_instrument_id),
      targetInstrumentId: String(r.target_instrument_id),
      chapterRef: r.chapter_ref ? String(r.chapter_ref) : null,
      sectionRef: r.section_ref ? String(r.section_ref) : null,
      clauseRef: r.clause_ref ? String(r.clause_ref) : null,
      tableRef: r.table_ref ? String(r.table_ref) : null,
      operation: r.operation as AffectedProvision['operation'],
      summary: r.summary ? String(r.summary) : null,
      effectiveFrom: toDateOnly(r.effective_from),
      effectiveTo: toDateOnly(r.effective_to),
      createdAt: toIso(r.created_at),
    }));
  }

  // Hybrid retrieval over authorized documents
  async searchChunks(params: {
    authorizedDocumentIds: string[];
    queryEmbedding?: number[];
    queryText: string;
    asOfDate?: string;
    topK: number;
  }): Promise<RetrievedChunk[]> {
    if (params.authorizedDocumentIds.length === 0) return [];
    const vecLiteral =
      params.queryEmbedding && params.queryEmbedding.length > 0
        ? this.toPgVectorLiteral(params.queryEmbedding)
        : null;

    const queryTokens = Array.from(
      new Set(
        params.queryText
          .toLowerCase()
          .split(/[\s,.;:!?'"()\[\]{}/\\|<>@#$%^&*+=~`]+/)
          .map((t) => t.trim())
          .filter((t) => t.length >= 2),
      ),
    ).slice(0, 24);
    const orTsQuery = queryTokens.join(' | ');

    const res = await this.pool.query(
      `SELECT
         c.*,
         d.title AS document_title,
         dv.version_number,
         COALESCE(ri.title, d.title) AS instrument_title,
         ri.instrument_type,
         COALESCE(ri.effective_from, dv.effective_from) AS eff_from,
         COALESCE(ri.effective_to, dv.effective_to) AS eff_to,
         CASE WHEN $3::vector IS NOT NULL AND e.embedding IS NOT NULL
              THEN GREATEST(0, 1 - (e.embedding <=> $3::vector))
              ELSE 0 END AS vec_score,
         CASE WHEN $2 <> ''
              THEN ts_rank(c.search_vector || to_tsvector('simple', coalesce(d.title, '')), to_tsquery('simple', $2))
              ELSE 0 END AS kw_score
       FROM document_chunks c
       INNER JOIN documents d ON d.id = c.document_id
       INNER JOIN document_versions dv ON dv.id = c.document_version_id
       LEFT JOIN regulatory_instruments ri ON ri.id = c.instrument_id
       LEFT JOIN document_embeddings e ON e.chunk_id = c.id
       WHERE c.document_id = ANY($1::uuid[])
         AND (d.status = 'published' OR dv.status = 'published')
         AND ($4::date IS NULL OR (
           (COALESCE(ri.effective_from, dv.effective_from) IS NULL OR COALESCE(ri.effective_from, dv.effective_from) <= $4::date)
           AND (COALESCE(ri.effective_to, dv.effective_to) IS NULL OR COALESCE(ri.effective_to, dv.effective_to) >= $4::date)
         ))
       ORDER BY (
         0.55 * CASE WHEN $3::vector IS NOT NULL AND e.embedding IS NOT NULL THEN GREATEST(0, 1 - (e.embedding <=> $3::vector)) ELSE 0 END
         + 0.45 * LEAST(1, CASE WHEN $2 <> '' THEN ts_rank(c.search_vector || to_tsvector('simple', coalesce(d.title, '')), to_tsquery('simple', $2)) ELSE 0 END)
       ) DESC
       LIMIT $5`,
      [
        params.authorizedDocumentIds,
        orTsQuery,
        vecLiteral,
        params.asOfDate ?? null,
        params.topK,
      ]
    );

    return res.rows.map((r) => {
      const vecScore = Number(r.vec_score ?? 0);
      const kwScore = Math.min(1, Number(r.kw_score ?? 0));
      const score = vecLiteral ? 0.55 * vecScore + 0.45 * kwScore : kwScore;
      const matchType: RetrievedChunk['matchType'] =
        vecScore > 0 && kwScore > 0 ? 'hybrid' : vecScore > 0 ? 'vector' : 'keyword';
      return {
        chunk: mapChunk(r),
        documentTitle: String(r.document_title),
        instrumentTitle: r.instrument_title ? String(r.instrument_title) : null,
        instrumentType: (r.instrument_type as InstrumentType) ?? null,
        versionNumber: String(r.version_number),
        effectiveFrom: toDateOnly(r.eff_from),
        effectiveTo: toDateOnly(r.eff_to),
        score,
        matchType,
      };
    });
  }

  // Chat
  async createChatSession(
    input: Omit<ChatSession, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<ChatSession> {
    const res = await this.pool.query(
      `INSERT INTO chat_sessions (id, user_id, title, language)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4) RETURNING *`,
      [input.id ?? null, input.userId, input.title, input.language]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      userId: String(r.user_id),
      title: r.title ? String(r.title) : null,
      language: r.language as ChatSession['language'],
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  async getChatSessionById(id: string): Promise<ChatSession | null> {
    const res = await this.pool.query(`SELECT * FROM chat_sessions WHERE id = $1`, [id]);
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      id: String(r.id),
      userId: String(r.user_id),
      title: r.title ? String(r.title) : null,
      language: r.language as ChatSession['language'],
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  async listChatSessionsByUser(userId: string): Promise<ChatSession[]> {
    const res = await this.pool.query(
      `SELECT * FROM chat_sessions WHERE user_id = $1 ORDER BY updated_at DESC`,
      [userId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      title: r.title ? String(r.title) : null,
      language: r.language as ChatSession['language'],
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));
  }

  async createChatMessage(
    input: Omit<ChatMessage, 'id' | 'createdAt'> & { id?: string }
  ): Promise<ChatMessage> {
    const res = await this.pool.query(
      `INSERT INTO chat_messages (id, session_id, role, content, language, insufficient_evidence, model_used, tokens_used)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        input.id ?? null,
        input.sessionId,
        input.role,
        input.content,
        input.language,
        input.insufficientEvidence,
        input.modelUsed,
        input.tokensUsed,
      ]
    );
    await this.pool.query(`UPDATE chat_sessions SET updated_at = NOW() WHERE id = $1`, [
      input.sessionId,
    ]);
    const r = res.rows[0];
    return {
      id: String(r.id),
      sessionId: String(r.session_id),
      role: r.role as ChatMessage['role'],
      content: String(r.content),
      language: r.language as ChatMessage['language'],
      insufficientEvidence: Boolean(r.insufficient_evidence),
      modelUsed: r.model_used ? String(r.model_used) : null,
      tokensUsed: r.tokens_used != null ? Number(r.tokens_used) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listChatMessages(sessionId: string): Promise<ChatMessage[]> {
    const res = await this.pool.query(
      `SELECT * FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC`,
      [sessionId]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      sessionId: String(r.session_id),
      role: r.role as ChatMessage['role'],
      content: String(r.content),
      language: r.language as ChatMessage['language'],
      insufficientEvidence: Boolean(r.insufficient_evidence),
      modelUsed: r.model_used ? String(r.model_used) : null,
      tokensUsed: r.tokens_used != null ? Number(r.tokens_used) : null,
      createdAt: toIso(r.created_at),
    }));
  }

  async insertMessageSources(
    sources: Array<Omit<MessageSource, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<MessageSource[]> {
    const inserted: MessageSource[] = [];
    for (const s of sources) {
      const res = await this.pool.query(
        `INSERT INTO message_sources (id, message_id, document_id, document_version_id, instrument_id, chunk_id, table_id, section_ref, page_number, snippet, relevance_score)
         VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [
          s.id ?? null,
          s.messageId,
          s.documentId,
          s.documentVersionId,
          s.instrumentId,
          s.chunkId,
          s.tableId,
          s.sectionRef,
          s.pageNumber,
          s.snippet,
          s.relevanceScore,
        ]
      );
      const r = res.rows[0];
      inserted.push({
        id: String(r.id),
        messageId: String(r.message_id),
        documentId: String(r.document_id),
        documentVersionId: String(r.document_version_id),
        instrumentId: r.instrument_id ? String(r.instrument_id) : null,
        chunkId: r.chunk_id ? String(r.chunk_id) : null,
        tableId: r.table_id ? String(r.table_id) : null,
        sectionRef: r.section_ref ? String(r.section_ref) : null,
        pageNumber: r.page_number != null ? Number(r.page_number) : null,
        snippet: String(r.snippet),
        relevanceScore: Number(r.relevance_score),
        createdAt: toIso(r.created_at),
      });
    }
    return inserted;
  }

  async listMessageSources(messageId: string): Promise<MessageSource[]> {
    const res = await this.pool.query(`SELECT * FROM message_sources WHERE message_id = $1`, [
      messageId,
    ]);
    return res.rows.map((r) => ({
      id: String(r.id),
      messageId: String(r.message_id),
      documentId: String(r.document_id),
      documentVersionId: String(r.document_version_id),
      instrumentId: r.instrument_id ? String(r.instrument_id) : null,
      chunkId: r.chunk_id ? String(r.chunk_id) : null,
      tableId: r.table_id ? String(r.table_id) : null,
      sectionRef: r.section_ref ? String(r.section_ref) : null,
      pageNumber: r.page_number != null ? Number(r.page_number) : null,
      snippet: String(r.snippet),
      relevanceScore: Number(r.relevance_score),
      createdAt: toIso(r.created_at),
    }));
  }

  async createMessageFeedback(
    input: Omit<MessageFeedback, 'id' | 'createdAt'> & { id?: string }
  ): Promise<MessageFeedback> {
    const res = await this.pool.query(
      `INSERT INTO message_feedback (id, message_id, user_id, rating, comment)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5) RETURNING *`,
      [input.id ?? null, input.messageId, input.userId, input.rating, input.comment]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      messageId: String(r.message_id),
      userId: String(r.user_id),
      rating: r.rating as MessageFeedback['rating'],
      comment: r.comment ? String(r.comment) : null,
      createdAt: toIso(r.created_at),
    };
  }

  // Admin & Settings
  async upsertAIProvider(
    input: Omit<AIProvider, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<AIProvider> {
    const res = await this.pool.query(
      `INSERT INTO ai_providers (id, name, provider_type, base_url, is_active, config)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT (name) DO UPDATE SET provider_type = EXCLUDED.provider_type, base_url = EXCLUDED.base_url, is_active = EXCLUDED.is_active, config = EXCLUDED.config, updated_at = NOW()
       RETURNING *`,
      [input.id ?? null, input.name, input.providerType, input.baseUrl, input.isActive, JSON.stringify(input.config ?? {})]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      providerType: r.provider_type as AIProvider['providerType'],
      baseUrl: r.base_url ? String(r.base_url) : null,
      isActive: Boolean(r.is_active),
      config: (r.config as Record<string, unknown>) ?? {},
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  async listAIProviders(): Promise<AIProvider[]> {
    const res = await this.pool.query(`SELECT * FROM ai_providers ORDER BY name`);
    return res.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      providerType: r.provider_type as AIProvider['providerType'],
      baseUrl: r.base_url ? String(r.base_url) : null,
      isActive: Boolean(r.is_active),
      config: (r.config as Record<string, unknown>) ?? {},
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    }));
  }

  async upsertAIModel(
    input: Omit<AIModel, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AIModel> {
    const res = await this.pool.query(
      `INSERT INTO ai_models (id, provider_id, model_name, capability, dimensions, is_default, is_active)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7) RETURNING *`,
      [input.id ?? null, input.providerId, input.modelName, input.capability, input.dimensions, input.isDefault, input.isActive]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      providerId: String(r.provider_id),
      modelName: String(r.model_name),
      capability: r.capability as AIModel['capability'],
      dimensions: r.dimensions != null ? Number(r.dimensions) : null,
      isDefault: Boolean(r.is_default),
      isActive: Boolean(r.is_active),
      createdAt: toIso(r.created_at),
    };
  }

  async listAIModels(): Promise<AIModel[]> {
    const res = await this.pool.query(`SELECT * FROM ai_models ORDER BY model_name`);
    return res.rows.map((r) => ({
      id: String(r.id),
      providerId: String(r.provider_id),
      modelName: String(r.model_name),
      capability: r.capability as AIModel['capability'],
      dimensions: r.dimensions != null ? Number(r.dimensions) : null,
      isDefault: Boolean(r.is_default),
      isActive: Boolean(r.is_active),
      createdAt: toIso(r.created_at),
    }));
  }

  async setSystemSetting(
    key: string,
    value: unknown,
    description?: string,
    updatedBy?: string | null
  ): Promise<SystemSetting> {
    const res = await this.pool.query(
      `INSERT INTO system_settings (key, value, description, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $3, $4, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = COALESCE(EXCLUDED.description, system_settings.description), updated_by = EXCLUDED.updated_by, updated_at = NOW()
       RETURNING *`,
      [key, JSON.stringify(value), description ?? null, updatedBy ?? null]
    );
    const r = res.rows[0];
    return {
      key: String(r.key),
      value: r.value,
      description: r.description ? String(r.description) : null,
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: toIso(r.updated_at),
    };
  }

  async getSystemSetting(key: string): Promise<SystemSetting | null> {
    const res = await this.pool.query(`SELECT * FROM system_settings WHERE key = $1`, [key]);
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      key: String(r.key),
      value: r.value,
      description: r.description ? String(r.description) : null,
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      updatedAt: toIso(r.updated_at),
    };
  }

  async createAuditLog(
    input: Omit<AuditLog, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AuditLog> {
    const res = await this.pool.query(
      `INSERT INTO audit_logs (id, actor_user_id, action, resource_type, resource_id, details, ip_address)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6::jsonb, $7) RETURNING *`,
      [
        input.id ?? null,
        input.actorUserId,
        input.action,
        input.resourceType,
        input.resourceId,
        JSON.stringify(input.details ?? {}),
        input.ipAddress,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      action: String(r.action),
      resourceType: String(r.resource_type),
      resourceId: r.resource_id ? String(r.resource_id) : null,
      details: (r.details as Record<string, unknown>) ?? {},
      ipAddress: r.ip_address ? String(r.ip_address) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listAuditLogs(limit = 100): Promise<AuditLog[]> {
    const res = await this.pool.query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`, [
      limit,
    ]);
    return res.rows.map((r) => ({
      id: String(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      action: String(r.action),
      resourceType: String(r.resource_type),
      resourceId: r.resource_id ? String(r.resource_id) : null,
      details: (r.details as Record<string, unknown>) ?? {},
      ipAddress: r.ip_address ? String(r.ip_address) : null,
      createdAt: toIso(r.created_at),
    }));
  }

  async createUsageRecord(
    input: Omit<UsageRecord, 'id' | 'createdAt'> & { id?: string }
  ): Promise<UsageRecord> {
    const res = await this.pool.query(
      `INSERT INTO usage_records (id, user_id, chat_session_id, model_name, prompt_tokens, completion_tokens, total_tokens, estimated_cost_usd)
       VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        input.id ?? null,
        input.userId,
        input.chatSessionId,
        input.modelName,
        input.promptTokens,
        input.completionTokens,
        input.totalTokens,
        input.estimatedCostUsd,
      ]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      userId: String(r.user_id),
      chatSessionId: r.chat_session_id ? String(r.chat_session_id) : null,
      modelName: String(r.model_name),
      promptTokens: Number(r.prompt_tokens),
      completionTokens: Number(r.completion_tokens),
      totalTokens: Number(r.total_tokens),
      estimatedCostUsd: Number(r.estimated_cost_usd),
      createdAt: toIso(r.created_at),
    };
  }

  async listUsageRecords(userId?: string): Promise<UsageRecord[]> {
    const res = userId
      ? await this.pool.query(`SELECT * FROM usage_records WHERE user_id = $1 ORDER BY created_at DESC`, [
          userId,
        ])
      : await this.pool.query(`SELECT * FROM usage_records ORDER BY created_at DESC`);
    return res.rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      chatSessionId: r.chat_session_id ? String(r.chat_session_id) : null,
      modelName: String(r.model_name),
      promptTokens: Number(r.prompt_tokens),
      completionTokens: Number(r.completion_tokens),
      totalTokens: Number(r.total_tokens),
      estimatedCostUsd: Number(r.estimated_cost_usd),
      createdAt: toIso(r.created_at),
    }));
  }
}

