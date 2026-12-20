import { v4 as uuidv4 } from 'uuid';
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
  UserRole,
  UserRoleName,
  UserSession,
} from '../types/domain.js';

function nowIso(): string {
  return new Date().toISOString();
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function isDateWithinRange(
  targetDate: string,
  effectiveFrom: string | null | undefined,
  effectiveTo: string | null | undefined
): boolean {
  if (effectiveFrom && targetDate < effectiveFrom) return false;
  if (effectiveTo && targetDate > effectiveTo) return false;
  return true;
}

export class MemoryDatabaseAdapter implements IDatabaseAdapter {
  public readonly mode = 'memory' as const;

  private users = new Map<string, User>();
  private userSessions = new Map<string, UserSession>();
  private roles = new Map<UserRoleName, Role>();
  private userRoles: UserRole[] = [];
  private documentCategories = new Map<string, DocumentCategory>();
  private documents = new Map<string, Document>();
  private documentPermissions = new Map<string, DocumentPermission>();
  private documentVersions = new Map<string, DocumentVersion>();
  private documentFiles = new Map<string, DocumentFile>();
  private documentChunks = new Map<string, DocumentChunk>();
  private documentTables = new Map<string, DocumentTable>();
  private documentEmbeddings = new Map<string, DocumentEmbedding>(); // keyed by chunkId
  private processingJobs = new Map<string, DocumentProcessingJob>();
  private regulatorySeries = new Map<string, RegulatorySeries>();
  private regulatoryInstruments = new Map<string, RegulatoryInstrument>();
  private instrumentRelationships = new Map<string, InstrumentRelationship>();
  private instrumentApplicabilities = new Map<string, InstrumentApplicability>();
  private affectedProvisions = new Map<string, AffectedProvision>();
  private chatSessions = new Map<string, ChatSession>();
  private chatMessages = new Map<string, ChatMessage>();
  private messageSources = new Map<string, MessageSource>();
  private messageFeedback = new Map<string, MessageFeedback>();
  private aiProviders = new Map<string, AIProvider>();
  private aiModels = new Map<string, AIModel>();
  private systemSettings = new Map<string, SystemSetting>();
  private auditLogs: AuditLog[] = [];
  private usageRecords: UsageRecord[] = [];

  async init(): Promise<void> {
    await this.ensureRole('super_admin', 'Full system administration');
    await this.ensureRole('admin', 'Document and permission administration');
    await this.ensureRole('individual_user', 'Authorized document access and AI chat');
    if (!this.systemSettings.has('default_document_access_policy')) {
      await this.setSystemSetting(
        'default_document_access_policy',
        'deny',
        'Default access policy for newly uploaded documents'
      );
    }
  }

  async close(): Promise<void> {
    // No-op for in-memory adapter
  }

  // Users & Auth
  async createUser(
    input: Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<User> {
    const emailLower = input.email.toLowerCase();
    for (const existing of this.users.values()) {
      if (existing.email.toLowerCase() === emailLower) {
        throw new Error(`User with email ${input.email} already exists`);
      }
    }
    const now = nowIso();
    const user: User = {
      ...input,
      id: input.id ?? uuidv4(),
      email: emailLower,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    return user;
  }

  async getUserById(id: string): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const lower = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email.toLowerCase() === lower) return user;
    }
    return null;
  }

  async listUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async updateUser(
    id: string,
    patch: Partial<Pick<User, 'fullName' | 'status' | 'passwordHash' | 'usageLimitTokens'>>
  ): Promise<User | null> {
    const user = this.users.get(id);
    if (!user) return null;
    const updated: User = { ...user, ...patch, updatedAt: nowIso() };
    this.users.set(id, updated);
    return updated;
  }

  async ensureRole(name: UserRoleName, description?: string): Promise<Role> {
    const existing = this.roles.get(name);
    if (existing) return existing;
    const role: Role = {
      id: uuidv4(),
      name,
      description: description ?? null,
      createdAt: nowIso(),
    };
    this.roles.set(name, role);
    return role;
  }

  async assignRole(userId: string, roleName: UserRoleName, assignedBy?: string | null): Promise<void> {
    const role = await this.ensureRole(roleName);
    const exists = this.userRoles.some((ur) => ur.userId === userId && ur.roleId === role.id);
    if (!exists) {
      this.userRoles.push({
        userId,
        roleId: role.id,
        assignedAt: nowIso(),
        assignedBy: assignedBy ?? null,
      });
    }
  }

  async getUserRoles(userId: string): Promise<UserRoleName[]> {
    const roleIds = new Set(this.userRoles.filter((ur) => ur.userId === userId).map((ur) => ur.roleId));
    const names: UserRoleName[] = [];
    for (const role of this.roles.values()) {
      if (roleIds.has(role.id)) names.push(role.name);
    }
    return names;
  }

  // Sessions
  async createUserSession(
    input: Omit<UserSession, 'id' | 'createdAt'> & { id?: string }
  ): Promise<UserSession> {
    const session: UserSession = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.userSessions.set(session.id, session);
    return session;
  }

  async getUserSessionById(id: string): Promise<UserSession | null> {
    return this.userSessions.get(id) ?? null;
  }

  async getUserSessionByRefreshHash(refreshTokenHash: string): Promise<UserSession | null> {
    for (const s of this.userSessions.values()) {
      if (s.refreshTokenHash === refreshTokenHash) return s;
    }
    return null;
  }

  async revokeUserSession(id: string, replacedBySessionId?: string | null): Promise<void> {
    const s = this.userSessions.get(id);
    if (s) {
      s.revokedAt = nowIso();
      if (replacedBySessionId !== undefined) {
        s.replacedBySessionId = replacedBySessionId;
      }
    }
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    const now = nowIso();
    for (const s of this.userSessions.values()) {
      if (s.userId === userId && !s.revokedAt) {
        s.revokedAt = now;
      }
    }
  }

  // Categories & Documents
  async createDocumentCategory(
    input: Omit<DocumentCategory, 'id' | 'createdAt'> & { id?: string }
  ): Promise<DocumentCategory> {
    const cat: DocumentCategory = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.documentCategories.set(cat.id, cat);
    return cat;
  }

  async listDocumentCategories(): Promise<DocumentCategory[]> {
    return Array.from(this.documentCategories.values());
  }

  async createDocument(
    input: Omit<Document, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<Document> {
    const now = nowIso();
    const doc: Document = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.documents.set(doc.id, doc);
    return doc;
  }

  async getDocumentById(id: string): Promise<Document | null> {
    return this.documents.get(id) ?? null;
  }

  async listDocuments(): Promise<Document[]> {
    return Array.from(this.documents.values());
  }

  async updateDocument(
    id: string,
    patch: Partial<Omit<Document, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<Document | null> {
    const doc = this.documents.get(id);
    if (!doc) return null;
    const updated: Document = { ...doc, ...patch, updatedAt: nowIso() };
    this.documents.set(id, updated);
    return updated;
  }

  // Versions & Files
  async createDocumentVersion(
    input: Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentVersion> {
    const now = nowIso();
    const ver: DocumentVersion = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.documentVersions.set(ver.id, ver);
    return ver;
  }

  async getDocumentVersionById(id: string): Promise<DocumentVersion | null> {
    return this.documentVersions.get(id) ?? null;
  }

  async listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
    return Array.from(this.documentVersions.values()).filter((v) => v.documentId === documentId);
  }

  async updateDocumentVersion(
    id: string,
    patch: Partial<Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<DocumentVersion | null> {
    const ver = this.documentVersions.get(id);
    if (!ver) return null;
    const updated: DocumentVersion = { ...ver, ...patch, updatedAt: nowIso() };
    this.documentVersions.set(id, updated);
    return updated;
  }

  async createDocumentFile(
    input: Omit<DocumentFile, 'id' | 'createdAt'> & { id?: string }
  ): Promise<DocumentFile> {
    const file: DocumentFile = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.documentFiles.set(file.id, file);
    return file;
  }

  async getDocumentFileById(id: string): Promise<DocumentFile | null> {
    return this.documentFiles.get(id) ?? null;
  }

  async listDocumentFilesByVersion(documentVersionId: string): Promise<DocumentFile[]> {
    return Array.from(this.documentFiles.values()).filter(
      (f) => f.documentVersionId === documentVersionId
    );
  }

  // Chunks, Tables, Embeddings, Jobs
  async insertDocumentChunks(
    chunks: Array<Omit<DocumentChunk, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentChunk[]> {
    const now = nowIso();
    const inserted: DocumentChunk[] = [];
    for (const c of chunks) {
      const chunk: DocumentChunk = {
        ...c,
        id: c.id ?? uuidv4(),
        createdAt: now,
      };
      this.documentChunks.set(chunk.id, chunk);
      inserted.push(chunk);
    }
    return inserted;
  }

  async listDocumentChunksByDocument(documentId: string): Promise<DocumentChunk[]> {
    return Array.from(this.documentChunks.values())
      .filter((c) => c.documentId === documentId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  async listDocumentChunksByVersion(documentVersionId: string): Promise<DocumentChunk[]> {
    return Array.from(this.documentChunks.values())
      .filter((c) => c.documentVersionId === documentVersionId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  async deleteDocumentChunksByVersion(documentVersionId: string): Promise<void> {
    for (const [id, c] of this.documentChunks.entries()) {
      if (c.documentVersionId === documentVersionId) {
        this.documentChunks.delete(id);
        this.documentEmbeddings.delete(id);
      }
    }
  }

  async insertDocumentTables(
    tables: Array<Omit<DocumentTable, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentTable[]> {
    const now = nowIso();
    const inserted: DocumentTable[] = [];
    for (const t of tables) {
      const table: DocumentTable = {
        ...t,
        id: t.id ?? uuidv4(),
        createdAt: now,
      };
      this.documentTables.set(table.id, table);
      inserted.push(table);
    }
    return inserted;
  }

  async listDocumentTablesByVersion(documentVersionId: string): Promise<DocumentTable[]> {
    return Array.from(this.documentTables.values())
      .filter((t) => t.documentVersionId === documentVersionId)
      .sort((a, b) => a.tableIndex - b.tableIndex);
  }

  async deleteDocumentTablesByVersion(documentVersionId: string): Promise<void> {
    for (const [id, t] of this.documentTables.entries()) {
      if (t.documentVersionId === documentVersionId) {
        this.documentTables.delete(id);
      }
    }
  }

  async insertDocumentEmbeddings(
    embeddings: Array<Omit<DocumentEmbedding, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<DocumentEmbedding[]> {
    const now = nowIso();
    const inserted: DocumentEmbedding[] = [];
    for (const e of embeddings) {
      const emb: DocumentEmbedding = {
        ...e,
        id: e.id ?? uuidv4(),
        createdAt: now,
      };
      this.documentEmbeddings.set(emb.chunkId, emb);
      inserted.push(emb);
    }
    return inserted;
  }

  async getEmbeddingsByChunkIds(chunkIds: string[]): Promise<DocumentEmbedding[]> {
    const result: DocumentEmbedding[] = [];
    for (const id of chunkIds) {
      const emb = this.documentEmbeddings.get(id);
      if (emb) result.push(emb);
    }
    return result;
  }

  async createProcessingJob(
    input: Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentProcessingJob> {
    const now = nowIso();
    const job: DocumentProcessingJob = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.processingJobs.set(job.id, job);
    return job;
  }

  async getProcessingJobById(id: string): Promise<DocumentProcessingJob | null> {
    return this.processingJobs.get(id) ?? null;
  }

  async listProcessingJobs(documentId?: string): Promise<DocumentProcessingJob[]> {
    const all = Array.from(this.processingJobs.values());
    return documentId ? all.filter((j) => j.documentId === documentId) : all;
  }

  async updateProcessingJob(
    id: string,
    patch: Partial<Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<DocumentProcessingJob | null> {
    const job = this.processingJobs.get(id);
    if (!job) return null;
    const updated: DocumentProcessingJob = { ...job, ...patch, updatedAt: nowIso() };
    this.processingJobs.set(id, updated);
    return updated;
  }

  // Permissions
  async upsertDocumentPermission(
    input: Omit<DocumentPermission, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<DocumentPermission> {
    const now = nowIso();
    // Match existing by (documentId, userId)
    for (const existing of this.documentPermissions.values()) {
      if (
        existing.documentId === input.documentId &&
        existing.userId === input.userId &&
        existing.isGlobalPlatformWide === input.isGlobalPlatformWide
      ) {
        const updated: DocumentPermission = {
          ...existing,
          ...input,
          id: existing.id,
          updatedAt: now,
        };
        this.documentPermissions.set(existing.id, updated);
        return updated;
      }
    }
    const perm: DocumentPermission = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.documentPermissions.set(perm.id, perm);
    return perm;
  }

  async listDocumentPermissions(filter?: {
    documentId?: string;
    userId?: string;
  }): Promise<DocumentPermission[]> {
    return Array.from(this.documentPermissions.values()).filter((p) => {
      if (filter?.documentId && p.documentId !== filter.documentId) return false;
      if (filter?.userId !== undefined && p.userId !== filter.userId) return false;
      return true;
    });
  }

  async deleteDocumentPermission(id: string): Promise<void> {
    this.documentPermissions.delete(id);
  }

  async isDocumentAuthorizedForUser(userId: string, documentId: string): Promise<boolean> {
    const doc = this.documents.get(documentId);
    if (!doc || doc.status === 'archived') return false;

    const now = nowIso();
    const perms = Array.from(this.documentPermissions.values()).filter(
      (p) => p.documentId === documentId && (!p.expiresAt || p.expiresAt > now)
    );

    const userPerm = perms.find((p) => p.userId === userId && !p.isGlobalPlatformWide);
    if (userPerm) {
      return userPerm.effect === 'allow';
    }

    const globalPerm = perms.find((p) => p.isGlobalPlatformWide);
    if (globalPerm) {
      return globalPerm.effect === 'allow';
    }

    if (doc.isPlatformWide) return true;
    return doc.defaultAccessPolicy === 'allow';
  }

  async getAuthorizedDocumentIds(userId: string): Promise<string[]> {
    const result: string[] = [];
    for (const doc of this.documents.values()) {
      if (await this.isDocumentAuthorizedForUser(userId, doc.id)) {
        result.push(doc.id);
      }
    }
    return result;
  }

  // Regulatory
  async createRegulatorySeries(
    input: Omit<RegulatorySeries, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<RegulatorySeries> {
    const now = nowIso();
    const series: RegulatorySeries = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.regulatorySeries.set(series.id, series);
    return series;
  }

  async listRegulatorySeries(): Promise<RegulatorySeries[]> {
    return Array.from(this.regulatorySeries.values());
  }

  async createRegulatoryInstrument(
    input: Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<RegulatoryInstrument> {
    const now = nowIso();
    const inst: RegulatoryInstrument = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.regulatoryInstruments.set(inst.id, inst);
    return inst;
  }

  async getRegulatoryInstrumentById(id: string): Promise<RegulatoryInstrument | null> {
    return this.regulatoryInstruments.get(id) ?? null;
  }

  async listRegulatoryInstruments(filter?: {
    seriesId?: string;
    documentId?: string;
    instrumentType?: InstrumentType;
  }): Promise<RegulatoryInstrument[]> {
    return Array.from(this.regulatoryInstruments.values()).filter((i) => {
      if (filter?.seriesId && i.seriesId !== filter.seriesId) return false;
      if (filter?.documentId && i.documentId !== filter.documentId) return false;
      if (filter?.instrumentType && i.instrumentType !== filter.instrumentType) return false;
      return true;
    });
  }

  async updateRegulatoryInstrument(
    id: string,
    patch: Partial<Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<RegulatoryInstrument | null> {
    const inst = this.regulatoryInstruments.get(id);
    if (!inst) return null;
    const updated: RegulatoryInstrument = { ...inst, ...patch, updatedAt: nowIso() };
    this.regulatoryInstruments.set(id, updated);
    return updated;
  }

  async createInstrumentRelationship(
    input: Omit<InstrumentRelationship, 'id' | 'createdAt'> & { id?: string }
  ): Promise<InstrumentRelationship> {
    const rel: InstrumentRelationship = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.instrumentRelationships.set(rel.id, rel);
    return rel;
  }

  async listInstrumentRelationships(instrumentId?: string): Promise<InstrumentRelationship[]> {
    const all = Array.from(this.instrumentRelationships.values());
    if (!instrumentId) return all;
    return all.filter(
      (r) => r.sourceInstrumentId === instrumentId || r.targetInstrumentId === instrumentId
    );
  }

  async createInstrumentApplicability(
    input: Omit<InstrumentApplicability, 'id' | 'createdAt'> & { id?: string }
  ): Promise<InstrumentApplicability> {
    const app: InstrumentApplicability = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.instrumentApplicabilities.set(app.id, app);
    return app;
  }

  async listInstrumentApplicability(instrumentId: string): Promise<InstrumentApplicability[]> {
    return Array.from(this.instrumentApplicabilities.values()).filter(
      (a) => a.instrumentId === instrumentId
    );
  }

  async createAffectedProvision(
    input: Omit<AffectedProvision, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AffectedProvision> {
    const prov: AffectedProvision = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.affectedProvisions.set(prov.id, prov);
    return prov;
  }

  async listAffectedProvisions(filter?: {
    amendmentInstrumentId?: string;
    targetInstrumentId?: string;
  }): Promise<AffectedProvision[]> {
    return Array.from(this.affectedProvisions.values()).filter((p) => {
      if (filter?.amendmentInstrumentId && p.amendmentInstrumentId !== filter.amendmentInstrumentId) {
        return false;
      }
      if (filter?.targetInstrumentId && p.targetInstrumentId !== filter.targetInstrumentId) {
        return false;
      }
      return true;
    });
  }

  // Hybrid retrieval over authorized documents
  async searchChunks(params: {
    authorizedDocumentIds: string[];
    queryEmbedding?: number[];
    queryText: string;
    asOfDate?: string;
    topK: number;
  }): Promise<RetrievedChunk[]> {
    const allowedSet = new Set(params.authorizedDocumentIds);
    if (allowedSet.size === 0) return [];

    const queryTokens = tokenize(params.queryText);
    const results: RetrievedChunk[] = [];

    for (const chunk of this.documentChunks.values()) {
      if (!allowedSet.has(chunk.documentId)) continue;

      const doc = this.documents.get(chunk.documentId);
      const ver = this.documentVersions.get(chunk.documentVersionId);
      if (!doc || !ver) continue;
      if (doc.status !== 'published' && ver.status !== 'published') continue;

      const inst = chunk.instrumentId
        ? this.regulatoryInstruments.get(chunk.instrumentId) ?? null
        : Array.from(this.regulatoryInstruments.values()).find(
            (ri) => ri.documentId === doc.id && (!ri.documentVersionId || ri.documentVersionId === ver.id)
          ) ?? null;

      const effectiveFrom = inst?.effectiveFrom ?? ver.effectiveFrom ?? null;
      const effectiveTo = inst?.effectiveTo ?? ver.effectiveTo ?? null;

      if (params.asOfDate && !isDateWithinRange(params.asOfDate, effectiveFrom, effectiveTo)) {
        continue;
      }

      // Keyword score
      const haystack = `${chunk.content} ${chunk.contentMalayalam ?? ''} ${chunk.sectionRef ?? ''} ${chunk.chapterRef ?? ''}`.toLowerCase();
      let keywordHits = 0;
      for (const tok of queryTokens) {
        if (haystack.includes(tok)) keywordHits++;
      }
      const keywordScore = queryTokens.length > 0 ? keywordHits / queryTokens.length : 0;

      // Vector score
      let vectorScore = 0;
      if (params.queryEmbedding && params.queryEmbedding.length > 0) {
        const emb = this.documentEmbeddings.get(chunk.id);
        if (emb) {
          vectorScore = Math.max(0, cosineSimilarity(params.queryEmbedding, emb.embedding));
        }
      }

      const combinedScore =
        params.queryEmbedding && params.queryEmbedding.length > 0
          ? 0.55 * vectorScore + 0.45 * keywordScore
          : keywordScore;

      const matchType: RetrievedChunk['matchType'] =
        vectorScore > 0 && keywordScore > 0
          ? 'hybrid'
          : vectorScore > 0
            ? 'vector'
            : 'keyword';

      results.push({
        chunk,
        documentTitle: doc.title,
        instrumentTitle: inst?.title ?? doc.title,
        instrumentType: inst?.instrumentType ?? null,
        versionNumber: ver.versionNumber,
        effectiveFrom,
        effectiveTo,
        score: combinedScore,
        matchType,
      });
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, params.topK);
  }

  // Chat
  async createChatSession(
    input: Omit<ChatSession, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<ChatSession> {
    const now = nowIso();
    const session: ChatSession = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.chatSessions.set(session.id, session);
    return session;
  }

  async getChatSessionById(id: string): Promise<ChatSession | null> {
    return this.chatSessions.get(id) ?? null;
  }

  async listChatSessionsByUser(userId: string): Promise<ChatSession[]> {
    return Array.from(this.chatSessions.values()).filter((s) => s.userId === userId);
  }

  async createChatMessage(
    input: Omit<ChatMessage, 'id' | 'createdAt'> & { id?: string }
  ): Promise<ChatMessage> {
    const msg: ChatMessage = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.chatMessages.set(msg.id, msg);
    const session = this.chatSessions.get(msg.sessionId);
    if (session) {
      session.updatedAt = nowIso();
    }
    return msg;
  }

  async listChatMessages(sessionId: string): Promise<ChatMessage[]> {
    return Array.from(this.chatMessages.values())
      .filter((m) => m.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async insertMessageSources(
    sources: Array<Omit<MessageSource, 'id' | 'createdAt'> & { id?: string }>
  ): Promise<MessageSource[]> {
    const now = nowIso();
    const inserted: MessageSource[] = [];
    for (const s of sources) {
      const ms: MessageSource = {
        ...s,
        id: s.id ?? uuidv4(),
        createdAt: now,
      };
      this.messageSources.set(ms.id, ms);
      inserted.push(ms);
    }
    return inserted;
  }

  async listMessageSources(messageId: string): Promise<MessageSource[]> {
    return Array.from(this.messageSources.values()).filter((s) => s.messageId === messageId);
  }

  async createMessageFeedback(
    input: Omit<MessageFeedback, 'id' | 'createdAt'> & { id?: string }
  ): Promise<MessageFeedback> {
    const fb: MessageFeedback = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.messageFeedback.set(fb.id, fb);
    return fb;
  }

  // Admin & Settings
  async upsertAIProvider(
    input: Omit<AIProvider, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<AIProvider> {
    const now = nowIso();
    for (const existing of this.aiProviders.values()) {
      if (existing.name === input.name) {
        const updated: AIProvider = { ...existing, ...input, id: existing.id, updatedAt: now };
        this.aiProviders.set(existing.id, updated);
        return updated;
      }
    }
    const prov: AIProvider = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: now,
      updatedAt: now,
    };
    this.aiProviders.set(prov.id, prov);
    return prov;
  }

  async listAIProviders(): Promise<AIProvider[]> {
    return Array.from(this.aiProviders.values());
  }

  async upsertAIModel(
    input: Omit<AIModel, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AIModel> {
    for (const existing of this.aiModels.values()) {
      if (existing.providerId === input.providerId && existing.modelName === input.modelName) {
        const updated: AIModel = { ...existing, ...input, id: existing.id };
        this.aiModels.set(existing.id, updated);
        return updated;
      }
    }
    const model: AIModel = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.aiModels.set(model.id, model);
    return model;
  }

  async listAIModels(): Promise<AIModel[]> {
    return Array.from(this.aiModels.values());
  }

  async setSystemSetting(
    key: string,
    value: unknown,
    description?: string,
    updatedBy?: string | null
  ): Promise<SystemSetting> {
    const setting: SystemSetting = {
      key,
      value,
      description: description ?? null,
      updatedBy: updatedBy ?? null,
      updatedAt: nowIso(),
    };
    this.systemSettings.set(key, setting);
    return setting;
  }

  async getSystemSetting(key: string): Promise<SystemSetting | null> {
    return this.systemSettings.get(key) ?? null;
  }

  async createAuditLog(
    input: Omit<AuditLog, 'id' | 'createdAt'> & { id?: string }
  ): Promise<AuditLog> {
    const log: AuditLog = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.auditLogs.push(log);
    return log;
  }

  async listAuditLogs(limit = 100): Promise<AuditLog[]> {
    return this.auditLogs.slice(-limit).reverse();
  }

  async createUsageRecord(
    input: Omit<UsageRecord, 'id' | 'createdAt'> & { id?: string }
  ): Promise<UsageRecord> {
    const rec: UsageRecord = {
      ...input,
      id: input.id ?? uuidv4(),
      createdAt: nowIso(),
    };
    this.usageRecords.push(rec);
    return rec;
  }

  async listUsageRecords(userId?: string): Promise<UsageRecord[]> {
    return userId ? this.usageRecords.filter((r) => r.userId === userId) : [...this.usageRecords];
  }
}

