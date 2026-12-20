// Domain types aligned with e:\Massit\Backend\src\types\domain.ts & routes/admin.ts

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
export type AIProviderType = 'mock' | 'openai' | 'anthropic' | 'google' | 'custom';
export type AICapability = 'chat' | 'embedding' | 'rerank' | 'ocr';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: UserRoleName[];
  status: AccountStatus;
}

export interface AdminAccount {
  id: string;
  email: string;
  fullName: string;
  status: AccountStatus;
  usageLimitTokens: number | null;
  roles: UserRoleName[];
  createdAt: string;
  updatedAt: string;
}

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
  publicationDate: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersessionDate: string | null;
  status: DocumentStatus;
  notes: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentProcessingJob {
  id: string;
  documentId: string;
  documentVersionId: string;
  documentFileId: string;
  status: ProcessingJobStatus;
  progress: number;
  ocrEngine: string | null;
  ocrConfidence: number | null;
  qualityFlags: string[];
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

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

export interface TimelineEntry {
  instrument: RegulatoryInstrument;
  relationships: InstrumentRelationship[];
  affectedProvisions: AffectedProvision[];
  isEffectiveOnDate?: boolean;
}

export interface DocumentPermission {
  id: string;
  documentId: string;
  userId: string | null;
  effect: PermissionEffect;
  isGlobalPlatformWide: boolean;
  grantedBy: string | null;
  reason: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AIProvider {
  id: string;
  name: string;
  providerType: AIProviderType;
  baseUrl: string | null;
  isActive: boolean;
  config: Record<string, unknown>;
  hasApiKey?: boolean;
  maskedApiKey?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveProviderSummary {
  chat: { providerType: AIProviderType; providerName: string; modelName: string };
  embedding: { providerType: AIProviderType; providerName: string; modelName: string; dimensions: number };
  ocr: { providerType: AIProviderType; providerName: string; modelName: string };
}

export interface AIModel {
  id: string;
  providerId: string;
  modelName: string;
  capability: AICapability;
  dimensions: number | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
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

export interface AnalyticsResponse {
  summary: {
    totalUsers: number;
    activeUsers: number;
    totalDocuments: number;
    publishedDocuments: number;
    processingJobs: {
      total: number;
      published: number;
      failed: number;
    };
    usage: {
      totalRequests: number;
      totalTokens: number;
      totalEstimatedCostUsd: number;
    };
  };
  auditLogs: AuditLog[];
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
}
