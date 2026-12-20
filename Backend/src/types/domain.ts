// Shared domain types, entity models, and service/repository contracts
// Aligned with Sections 3, 5, 6, 7, 11, 12, 13, 16 of AI_Document_Assistant_Production_Requirements.md

export type UserRoleName = 'super_admin' | 'admin' | 'individual_user';

export type AccountStatus = 'active' | 'inactive' | 'suspended';

export type InstrumentType =
  | 'principal_regulation'
  | 'major_release'
  | 'amendment'
  | 'special_order'
  | 'circular';

export type DocumentStatus =
  | 'draft'
  | 'processing'
  | 'pending_review'
  | 'published'
  | 'archived'
  | 'failed';

export type ProcessingJobStatus =
  | 'uploaded'
  | 'queued'
  | 'text_extraction'
  | 'ocr'
  | 'structure_table_extraction'
  | 'chunking'
  | 'embedding'
  | 'quality_checks'
  | 'published'
  | 'failed';

export type AmendmentOperation =
  | 'insert_provision'
  | 'replace_provision'
  | 'delete_provision'
  | 'modify_value'
  | 'add_exception'
  | 'clarify_provision';

export type RelationshipType =
  | 'amends'
  | 'supersedes'
  | 'superseded_by'
  | 'applies_to'
  | 'clarifies'
  | 'depends_on';

export type PermissionEffect = 'allow' | 'deny';

export type DefaultAccessPolicy = 'allow' | 'deny';

export type LanguageCode = 'en' | 'ml' | 'mixed';

export type MessageRole = 'user' | 'assistant' | 'system';

export type FeedbackRating = 'helpful' | 'unhelpful';

export type AIProviderType = 'mock' | 'openai' | 'anthropic' | 'google' | 'custom';

// ============================================================================
// 1. Identity & Permissions Entities
// ============================================================================

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  status: AccountStatus;
  usageLimitTokens: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  id: string;
  userId: string;
  refreshTokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  replacedBySessionId: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface Role {
  id: string;
  name: UserRoleName;
  description: string | null;
  createdAt: string;
}

export interface UserRole {
  userId: string;
  roleId: string;
  assignedAt: string;
  assignedBy: string | null;
}

export interface DocumentPermission {
  id: string;
  documentId: string;
  userId: string | null; // null when isGlobalPlatformWide is true
  effect: PermissionEffect;
  isGlobalPlatformWide: boolean;
  grantedBy: string | null;
  reason: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: UserRoleName[];
  status: AccountStatus;
}

// ============================================================================
// 2. Document Management Entities
// ============================================================================

export interface DocumentCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: string;
}

export interface Document {
  id: string;
  categoryId: string | null;
  title: string;
  referenceNumber: string | null;
  issuingAuthority: string | null;
  language: LanguageCode;
  status: DocumentStatus;
  defaultAccessPolicy: DefaultAccessPolicy;
  isPlatformWide: boolean;
  createdBy: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNumber: string;
  publicationDate: string | null; // ISO date YYYY-MM-DD
  effectiveFrom: string | null;   // ISO date YYYY-MM-DD
  effectiveTo: string | null;     // ISO date YYYY-MM-DD
  supersessionDate: string | null;
  status: DocumentStatus;
  notes: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentFile {
  id: string;
  documentVersionId: string;
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string | null;
  pageCount: number | null;
  createdAt: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentVersionId: string;
  instrumentId: string | null;
  chunkIndex: number;
  content: string;
  contentMalayalam: string | null;
  chapterRef: string | null;
  sectionRef: string | null;
  subsectionRef: string | null;
  clauseRef: string | null;
  pageStart: number;
  pageEnd: number;
  language: LanguageCode;
  isTable: boolean;
  tableId: string | null;
  tokenCount: number;
  qualityScore: number | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface DocumentTable {
  id: string;
  documentId: string;
  documentVersionId: string;
  tableIndex: number;
  title: string | null;
  sectionRef: string | null;
  pageNumber: number;
  headers: string[];
  rows: string[][];
  units: string | null;
  footnotes: string | null;
  markdownRepresentation: string;
  createdAt: string;
}

export interface DocumentEmbedding {
  id: string;
  chunkId: string;
  modelName: string;
  dimensions: number;
  embedding: number[];
  createdAt: string;
}

export interface DocumentProcessingJob {
  id: string;
  documentId: string;
  documentVersionId: string;
  documentFileId: string;
  status: ProcessingJobStatus;
  progress: number; // 0-100
  ocrEngine: string | null;
  ocrConfidence: number | null;
  qualityFlags: string[];
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 3. Regulatory Management Entities
// ============================================================================

export interface RegulatorySeries {
  id: string;
  name: string;
  code: string;
  jurisdiction: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegulatoryInstrument {
  id: string;
  seriesId: string | null;
  documentId: string;
  documentVersionId: string | null;
  instrumentType: InstrumentType;
  title: string;
  referenceNumber: string | null;
  issuingAuthority: string | null;
  publicationDate: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersessionDate: string | null;
  jurisdiction: string | null;
  applicabilityNotes: string | null;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InstrumentRelationship {
  id: string;
  sourceInstrumentId: string;
  targetInstrumentId: string;
  relationshipType: RelationshipType;
  description: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface InstrumentApplicability {
  id: string;
  instrumentId: string;
  category: string | null;
  jurisdiction: string | null;
  conditionText: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdAt: string;
}

export interface AffectedProvision {
  id: string;
  amendmentInstrumentId: string;
  targetInstrumentId: string;
  chapterRef: string | null;
  sectionRef: string | null;
  clauseRef: string | null;
  tableRef: string | null;
  operation: AmendmentOperation;
  summary: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  createdAt: string;
}

export interface ConsolidatedVersion {
  id: string;
  principalInstrumentId: string;
  versionLabel: string;
  asOfDate: string;
  status: 'draft' | 'approved' | 'published';
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface ConsolidatedVersionSource {
  id: string;
  consolidatedVersionId: string;
  instrumentId: string;
  affectedProvisionId: string | null;
  appliedOrder: number;
  createdAt: string;
}

// ============================================================================
// 4. Conversation Entities
// ============================================================================

export interface ChatSession {
  id: string;
  userId: string;
  title: string | null;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  language: LanguageCode;
  insufficientEvidence: boolean;
  modelUsed: string | null;
  tokensUsed: number | null;
  createdAt: string;
}

export interface MessageSource {
  id: string;
  messageId: string;
  documentId: string;
  documentVersionId: string;
  instrumentId: string | null;
  chunkId: string | null;
  tableId: string | null;
  sectionRef: string | null;
  pageNumber: number | null;
  snippet: string;
  relevanceScore: number;
  createdAt: string;
}

export interface MessageFeedback {
  id: string;
  messageId: string;
  userId: string;
  rating: FeedbackRating;
  comment: string | null;
  createdAt: string;
}

// ============================================================================
// 5. Administration & Configuration Entities
// ============================================================================

export interface AIProvider {
  id: string;
  name: string;
  providerType: AIProviderType;
  baseUrl: string | null;
  isActive: boolean;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface AIModel {
  id: string;
  providerId: string;
  modelName: string;
  capability: 'chat' | 'embedding' | 'rerank' | 'ocr';
  dimensions: number | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface SystemSetting {
  key: string;
  value: unknown;
  description: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface UsageRecord {
  id: string;
  userId: string;
  chatSessionId: string | null;
  modelName: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  createdAt: string;
}

// ============================================================================
// 6. Ingestion, RAG, OCR & AI Provider Contracts
// ============================================================================

export interface CitationSource {
  documentId: string;
  documentTitle: string;
  instrumentId: string | null;
  instrumentTitle: string | null;
  instrumentType: InstrumentType | null;
  versionId: string;
  versionNumber: string;
  chunkId: string | null;
  tableId: string | null;
  sectionRef: string | null;
  chapterRef: string | null;
  pageNumber: number;
  pageEnd: number;
  snippet: string;
  score: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export interface RetrievedChunk {
  chunk: DocumentChunk;
  documentTitle: string;
  instrumentTitle: string | null;
  instrumentType: InstrumentType | null;
  versionNumber: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  score: number;
  matchType: 'vector' | 'keyword' | 'hybrid';
}

export interface RetrievalQuery {
  userId: string;
  queryText: string;
  queryLanguage?: LanguageCode;
  asOfDate?: string; // ISO YYYY-MM-DD for date-aware / historical queries
  topK?: number;
  includeRelatedInstruments?: boolean;
}

export interface RetrievalResult {
  chunks: RetrievedChunk[];
  authorizedDocumentIds: string[];
  appliedAsOfDate: string | null;
}

export interface RAGAnswerResponse {
  answer: string;
  language: LanguageCode;
  insufficientEvidence: boolean;
  citations: CitationSource[];
  relatedInstruments: Array<{
    instrumentId: string;
    title: string;
    instrumentType: InstrumentType;
    relationshipType: RelationshipType;
    effectiveFrom: string | null;
    effectiveTo: string | null;
  }>;
  modelUsed: string;
  tokensUsed: number;
}

export interface OCRPageResult {
  pageNumber: number;
  text: string;
  confidence: number; // 0..1
  language: LanguageCode;
}

export interface OCRResult {
  engine: string;
  pages: OCRPageResult[];
  averageConfidence: number;
}

export interface IOCRProvider {
  readonly name: string;
  extractTextFromBuffer(buffer: Buffer, mimeType: string, languageHint?: LanguageCode): Promise<OCRResult>;
}

export interface IEmbeddingProvider {
  readonly modelName: string;
  readonly dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionResponse {
  content: string;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
}

export interface IChatCompletionProvider {
  readonly modelName: string;
  complete(messages: ChatCompletionMessage[]): Promise<ChatCompletionResponse>;
}

export interface IngestionInput {
  documentId: string;
  documentVersionId: string;
  documentFileId: string;
  instrumentId?: string | null;
  buffer: Buffer;
  mimeType: string;
  originalFilename: string;
  languageHint?: LanguageCode;
  autoPublish?: boolean;
}

export interface IngestionResult {
  job: DocumentProcessingJob;
  chunksCreated: number;
  tablesExtracted: number;
  embeddingsCreated: number;
}

// ============================================================================
// 7. Database / Repository Adapter Contract
// ============================================================================

export interface IDatabaseAdapter {
  readonly mode: 'postgres' | 'memory';
  init(): Promise<void>;
  close(): Promise<void>;

  // Users & Auth
  createUser(user: Omit<User, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<User>;
  getUserById(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  listUsers(): Promise<User[]>;
  updateUser(id: string, patch: Partial<Pick<User, 'fullName' | 'status' | 'passwordHash' | 'usageLimitTokens'>>): Promise<User | null>;

  // Roles
  ensureRole(name: UserRoleName, description?: string): Promise<Role>;
  assignRole(userId: string, roleName: UserRoleName, assignedBy?: string | null): Promise<void>;
  getUserRoles(userId: string): Promise<UserRoleName[]>;

  // Sessions
  createUserSession(session: Omit<UserSession, 'id' | 'createdAt'> & { id?: string }): Promise<UserSession>;
  getUserSessionById(id: string): Promise<UserSession | null>;
  getUserSessionByRefreshHash(refreshTokenHash: string): Promise<UserSession | null>;
  revokeUserSession(id: string, replacedBySessionId?: string | null): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;

  // Document Categories & Documents
  createDocumentCategory(cat: Omit<DocumentCategory, 'id' | 'createdAt'> & { id?: string }): Promise<DocumentCategory>;
  listDocumentCategories(): Promise<DocumentCategory[]>;

  createDocument(doc: Omit<Document, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<Document>;
  getDocumentById(id: string): Promise<Document | null>;
  listDocuments(): Promise<Document[]>;
  updateDocument(id: string, patch: Partial<Omit<Document, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Document | null>;

  // Document Versions & Files
  createDocumentVersion(ver: Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<DocumentVersion>;
  getDocumentVersionById(id: string): Promise<DocumentVersion | null>;
  listDocumentVersions(documentId: string): Promise<DocumentVersion[]>;
  updateDocumentVersion(id: string, patch: Partial<Omit<DocumentVersion, 'id' | 'createdAt' | 'updatedAt'>>): Promise<DocumentVersion | null>;

  createDocumentFile(file: Omit<DocumentFile, 'id' | 'createdAt'> & { id?: string }): Promise<DocumentFile>;
  getDocumentFileById(id: string): Promise<DocumentFile | null>;
  listDocumentFilesByVersion(documentVersionId: string): Promise<DocumentFile[]>;

  // Chunks, Tables, Embeddings, Processing Jobs
  insertDocumentChunks(chunks: Array<Omit<DocumentChunk, 'id' | 'createdAt'> & { id?: string }>): Promise<DocumentChunk[]>;
  listDocumentChunksByDocument(documentId: string): Promise<DocumentChunk[]>;
  listDocumentChunksByVersion(documentVersionId: string): Promise<DocumentChunk[]>;
  deleteDocumentChunksByVersion(documentVersionId: string): Promise<void>;

  insertDocumentTables(tables: Array<Omit<DocumentTable, 'id' | 'createdAt'> & { id?: string }>): Promise<DocumentTable[]>;
  listDocumentTablesByVersion(documentVersionId: string): Promise<DocumentTable[]>;
  deleteDocumentTablesByVersion(documentVersionId: string): Promise<void>;

  insertDocumentEmbeddings(embeddings: Array<Omit<DocumentEmbedding, 'id' | 'createdAt'> & { id?: string }>): Promise<DocumentEmbedding[]>;
  getEmbeddingsByChunkIds(chunkIds: string[]): Promise<DocumentEmbedding[]>;

  createProcessingJob(job: Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<DocumentProcessingJob>;
  getProcessingJobById(id: string): Promise<DocumentProcessingJob | null>;
  listProcessingJobs(documentId?: string): Promise<DocumentProcessingJob[]>;
  updateProcessingJob(id: string, patch: Partial<Omit<DocumentProcessingJob, 'id' | 'createdAt' | 'updatedAt'>>): Promise<DocumentProcessingJob | null>;

  // Permissions
  upsertDocumentPermission(perm: Omit<DocumentPermission, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<DocumentPermission>;
  listDocumentPermissions(filter?: { documentId?: string; userId?: string }): Promise<DocumentPermission[]>;
  deleteDocumentPermission(id: string): Promise<void>;
  getAuthorizedDocumentIds(userId: string): Promise<string[]>;
  isDocumentAuthorizedForUser(userId: string, documentId: string): Promise<boolean>;

  // Regulatory Series, Instruments, Relationships, Applicability, Affected Provisions
  createRegulatorySeries(series: Omit<RegulatorySeries, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<RegulatorySeries>;
  listRegulatorySeries(): Promise<RegulatorySeries[]>;

  createRegulatoryInstrument(inst: Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<RegulatoryInstrument>;
  getRegulatoryInstrumentById(id: string): Promise<RegulatoryInstrument | null>;
  listRegulatoryInstruments(filter?: { seriesId?: string; documentId?: string; instrumentType?: InstrumentType }): Promise<RegulatoryInstrument[]>;
  updateRegulatoryInstrument(id: string, patch: Partial<Omit<RegulatoryInstrument, 'id' | 'createdAt' | 'updatedAt'>>): Promise<RegulatoryInstrument | null>;

  createInstrumentRelationship(rel: Omit<InstrumentRelationship, 'id' | 'createdAt'> & { id?: string }): Promise<InstrumentRelationship>;
  listInstrumentRelationships(instrumentId?: string): Promise<InstrumentRelationship[]>;

  createInstrumentApplicability(app: Omit<InstrumentApplicability, 'id' | 'createdAt'> & { id?: string }): Promise<InstrumentApplicability>;
  listInstrumentApplicability(instrumentId: string): Promise<InstrumentApplicability[]>;

  createAffectedProvision(prov: Omit<AffectedProvision, 'id' | 'createdAt'> & { id?: string }): Promise<AffectedProvision>;
  listAffectedProvisions(filter?: { amendmentInstrumentId?: string; targetInstrumentId?: string }): Promise<AffectedProvision[]>;

  // Retrieval helpers (vector + keyword over authorized documents)
  searchChunks(params: {
    authorizedDocumentIds: string[];
    queryEmbedding?: number[];
    queryText: string;
    asOfDate?: string;
    topK: number;
  }): Promise<RetrievedChunk[]>;

  // Chat Sessions, Messages, Sources, Feedback
  createChatSession(session: Omit<ChatSession, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<ChatSession>;
  getChatSessionById(id: string): Promise<ChatSession | null>;
  listChatSessionsByUser(userId: string): Promise<ChatSession[]>;

  createChatMessage(msg: Omit<ChatMessage, 'id' | 'createdAt'> & { id?: string }): Promise<ChatMessage>;
  listChatMessages(sessionId: string): Promise<ChatMessage[]>;

  insertMessageSources(sources: Array<Omit<MessageSource, 'id' | 'createdAt'> & { id?: string }>): Promise<MessageSource[]>;
  listMessageSources(messageId: string): Promise<MessageSource[]>;

  createMessageFeedback(fb: Omit<MessageFeedback, 'id' | 'createdAt'> & { id?: string }): Promise<MessageFeedback>;

  // AI Settings, System Settings, Audit Logs, Usage Records
  upsertAIProvider(provider: Omit<AIProvider, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<AIProvider>;
  listAIProviders(): Promise<AIProvider[]>;
  upsertAIModel(model: Omit<AIModel, 'id' | 'createdAt'> & { id?: string }): Promise<AIModel>;
  listAIModels(): Promise<AIModel[]>;

  setSystemSetting(key: string, value: unknown, description?: string, updatedBy?: string | null): Promise<SystemSetting>;
  getSystemSetting(key: string): Promise<SystemSetting | null>;

  createAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'> & { id?: string }): Promise<AuditLog>;
  listAuditLogs(limit?: number): Promise<AuditLog[]>;

  createUsageRecord(rec: Omit<UsageRecord, 'id' | 'createdAt'> & { id?: string }): Promise<UsageRecord>;
  listUsageRecords(userId?: string): Promise<UsageRecord[]>;
}

