import { apiClient } from './client';
import type {
  AccountStatus,
  AdminAccount,
  AffectedProvision,
  AICapability,
  AIModel,
  AIProvider,
  AIProviderType,
  AmendmentOperation,
  AnalyticsResponse,
  DefaultAccessPolicy,
  Document,
  DocumentCategory,
  DocumentPermission,
  DocumentProcessingJob,
  DocumentVersion,
  InstrumentRelationship,
  InstrumentType,
  LanguageCode,
  PermissionEffect,
  RegulatoryInstrument,
  RegulatorySeries,
  RelationshipType,
  TimelineEntry,
  UserRoleName,
} from '@/types/domain';

export const adminApi = {
  // Accounts
  async listAccounts(): Promise<AdminAccount[]> {
    const { data } = await apiClient.get<{ accounts: AdminAccount[] }>('/admin/accounts');
    return data.accounts;
  },
  async createAccount(payload: {
    email: string;
    password: string;
    fullName: string;
    role?: UserRoleName;
    status?: AccountStatus;
    usageLimitTokens?: number | null;
  }) {
    const { data } = await apiClient.post('/admin/accounts', payload);
    return data;
  },
  async updateAccount(
    id: string,
    payload: {
      fullName?: string;
      status?: AccountStatus;
      usageLimitTokens?: number | null;
      role?: UserRoleName;
    },
  ) {
    const { data } = await apiClient.patch(`/admin/accounts/${id}`, payload);
    return data;
  },
  async resetPassword(id: string, newPassword: string) {
    await apiClient.post(`/admin/accounts/${id}/reset-password`, { newPassword });
  },

  // Categories
  async listCategories(): Promise<DocumentCategory[]> {
    const { data } = await apiClient.get<{ categories: DocumentCategory[] }>('/admin/categories');
    return data.categories;
  },
  async createCategory(payload: { name: string; slug: string; description?: string | null }) {
    const { data } = await apiClient.post<{ category: DocumentCategory }>('/admin/categories', payload);
    return data.category;
  },

  // Documents
  async listDocuments(): Promise<Document[]> {
    const { data } = await apiClient.get<{ documents: Document[] }>('/admin/documents');
    return data.documents;
  },
  async getDocumentDetail(id: string): Promise<{
    document: Document;
    versions: DocumentVersion[];
    instruments: RegulatoryInstrument[];
    jobs: DocumentProcessingJob[];
  }> {
    const { data } = await apiClient.get(`/admin/documents/${id}`);
    return data;
  },
  async uploadDocument(formData: FormData) {
    const { data } = await apiClient.post('/admin/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async updateDocument(
    id: string,
    payload: {
      title?: string;
      categoryId?: string | null;
      referenceNumber?: string | null;
      issuingAuthority?: string | null;
      language?: LanguageCode;
      defaultAccessPolicy?: DefaultAccessPolicy;
      isPlatformWide?: boolean;
    },
  ) {
    const { data } = await apiClient.patch<{ document: Document }>(`/admin/documents/${id}`, payload);
    return data.document;
  },
  async publishDocument(id: string) {
    const { data } = await apiClient.post<{ document: Document }>(`/admin/documents/${id}/publish`);
    return data.document;
  },
  async unpublishDocument(id: string) {
    const { data } = await apiClient.post<{ document: Document }>(`/admin/documents/${id}/unpublish`);
    return data.document;
  },
  async archiveDocument(id: string) {
    const { data } = await apiClient.post<{ document: Document }>(`/admin/documents/${id}/archive`);
    return data.document;
  },
  async reprocessDocument(id: string, versionId?: string) {
    const { data } = await apiClient.post(`/admin/documents/${id}/reprocess`, { versionId });
    return data;
  },

  // Versions
  async listVersions(documentId: string): Promise<DocumentVersion[]> {
    const { data } = await apiClient.get<{ versions: DocumentVersion[] }>('/admin/document-versions', {
      params: { documentId },
    });
    return data.versions;
  },
  async addDocumentVersion(formData: FormData) {
    const { data } = await apiClient.post('/admin/document-versions', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async approveVersion(versionId: string) {
    const { data } = await apiClient.patch<{ version: DocumentVersion }>(
      `/admin/document-versions/${versionId}/approve`,
    );
    return data.version;
  },

  // Processing jobs
  async listProcessingJobs(documentId?: string): Promise<DocumentProcessingJob[]> {
    const { data } = await apiClient.get<{ jobs: DocumentProcessingJob[] }>('/admin/processing-jobs', {
      params: documentId ? { documentId } : undefined,
    });
    return data.jobs;
  },
  async retryProcessingJob(jobId: string) {
    const { data } = await apiClient.post(`/admin/processing-jobs/${jobId}/retry`);
    return data;
  },

  // Regulatory Series, Amendments, Special Orders, Relationships
  async listSeries(): Promise<RegulatorySeries[]> {
    const { data } = await apiClient.get<{ series: RegulatorySeries[] }>('/admin/regulatory-series');
    return data.series;
  },
  async createSeries(payload: {
    name: string;
    code: string;
    jurisdiction?: string | null;
    description?: string | null;
  }) {
    const { data } = await apiClient.post<{ series: RegulatorySeries }>('/admin/regulatory-series', payload);
    return data.series;
  },
  async getSeriesTimeline(seriesId: string, asOfDate?: string): Promise<TimelineEntry[]> {
    const { data } = await apiClient.get<{ timeline: TimelineEntry[] }>(
      `/admin/regulatory-series/${seriesId}/timeline`,
      { params: asOfDate ? { asOfDate } : undefined },
    );
    return data.timeline;
  },
  async listAmendments(): Promise<RegulatoryInstrument[]> {
    const { data } = await apiClient.get<{ amendments: RegulatoryInstrument[] }>('/admin/amendments');
    return data.amendments;
  },
  async createAmendment(payload: {
    seriesId?: string | null;
    documentId: string;
    documentVersionId?: string | null;
    targetInstrumentId: string;
    title: string;
    referenceNumber?: string | null;
    issuingAuthority?: string | null;
    publicationDate?: string | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    jurisdiction?: string | null;
    applicabilityNotes?: string | null;
    reviewStatus?: 'pending' | 'approved' | 'rejected';
    affectedProvisions?: Array<{
      chapterRef?: string | null;
      sectionRef?: string | null;
      clauseRef?: string | null;
      tableRef?: string | null;
      operation: AmendmentOperation;
      summary?: string | null;
      effectiveFrom?: string | null;
      effectiveTo?: string | null;
    }>;
  }) {
    const { data } = await apiClient.post('/admin/amendments', payload);
    return data;
  },
  async addAffectedProvision(
    amendmentId: string,
    payload: {
      targetInstrumentId: string;
      chapterRef?: string | null;
      sectionRef?: string | null;
      clauseRef?: string | null;
      tableRef?: string | null;
      operation: AmendmentOperation;
      summary?: string | null;
    },
  ): Promise<AffectedProvision> {
    const { data } = await apiClient.post<{ affectedProvision: AffectedProvision }>(
      `/admin/amendments/${amendmentId}/affected-provisions`,
      payload,
    );
    return data.affectedProvision;
  },
  async listSpecialOrders(): Promise<RegulatoryInstrument[]> {
    const { data } = await apiClient.get<{ specialOrders: RegulatoryInstrument[] }>('/admin/special-orders');
    return data.specialOrders;
  },
  async createSpecialOrder(payload: {
    seriesId?: string | null;
    documentId: string;
    title: string;
    referenceNumber?: string | null;
    issuingAuthority?: string | null;
    publicationDate?: string | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    supersessionDate?: string | null;
    jurisdiction?: string | null;
    applicabilityNotes?: string | null;
    targetInstrumentIds?: string[];
  }) {
    const { data } = await apiClient.post('/admin/special-orders', payload);
    return data;
  },
  async linkSpecialOrder(
    specialOrderId: string,
    payload: {
      targetInstrumentId: string;
      relationshipType?: RelationshipType;
      description?: string | null;
    },
  ) {
    const { data } = await apiClient.post(`/admin/special-orders/${specialOrderId}/link`, payload);
    return data;
  },
  async listRelationships(instrumentId?: string): Promise<InstrumentRelationship[]> {
    const { data } = await apiClient.get<{ relationships: InstrumentRelationship[] }>('/admin/relationships', {
      params: instrumentId ? { instrumentId } : undefined,
    });
    return data.relationships;
  },
  async createRelationship(payload: {
    sourceInstrumentId: string;
    targetInstrumentId: string;
    relationshipType: RelationshipType;
    description?: string | null;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
  }) {
    const { data } = await apiClient.post<{ relationship: InstrumentRelationship }>('/admin/relationships', payload);
    return data.relationship;
  },

  // Permissions
  async listPermissions(filters?: { documentId?: string; userId?: string }): Promise<DocumentPermission[]> {
    const { data } = await apiClient.get<{ permissions: DocumentPermission[] }>('/admin/document-permissions', {
      params: filters,
    });
    return data.permissions;
  },
  async upsertPermission(payload: {
    documentId: string;
    userId?: string | null;
    effect: PermissionEffect;
    isGlobalPlatformWide?: boolean;
    reason?: string | null;
    expiresAt?: string | null;
  }): Promise<DocumentPermission> {
    const { data } = await apiClient.post<{ permission: DocumentPermission }>(
      '/admin/document-permissions',
      payload,
    );
    return data.permission;
  },
  async revokePermission(id: string) {
    await apiClient.delete(`/admin/document-permissions/${id}`);
  },

  // AI Settings & System Settings
  async getAISettings(): Promise<{
    providers: AIProvider[];
    models: AIModel[];
    defaultDocumentAccessPolicy: DefaultAccessPolicy;
    activeSummary?: import('@/types/domain').ActiveProviderSummary;
  }> {
    const { data } = await apiClient.get('/admin/ai-settings');
    return data;
  },
  async upsertProvider(payload: {
    id?: string;
    name: string;
    providerType: AIProviderType;
    baseUrl?: string | null;
    isActive?: boolean;
    config?: Record<string, unknown>;
  }): Promise<AIProvider> {
    const { data } = await apiClient.post<{ provider: AIProvider }>('/admin/ai-settings/providers', payload);
    return data.provider;
  },
  async upsertModel(payload: {
    id?: string;
    providerId: string;
    modelName: string;
    capability: AICapability;
    dimensions?: number | null;
    isDefault?: boolean;
    isActive?: boolean;
  }): Promise<AIModel> {
    const { data } = await apiClient.post<{ model: AIModel }>('/admin/ai-settings/models', payload);
    return data.model;
  },
  async updateSystemSetting(payload: { key: string; value: unknown; description?: string | null }) {
    const { data } = await apiClient.put('/admin/ai-settings/system', payload);
    return data;
  },

  // Analytics & Audit Logs
  async getAnalytics(auditLimit = 100): Promise<AnalyticsResponse> {
    const { data } = await apiClient.get<AnalyticsResponse>('/admin/analytics', {
      params: { auditLimit },
    });
    return data;
  },
};

export type InstrumentTypeAlias = InstrumentType;
