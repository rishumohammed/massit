import { apiClient } from './client';
import type {
  ChatMessage,
  ChatSession,
  Document,
  DocumentCategory,
  DocumentVersion,
  FeedbackRating,
  LanguageCode,
  MessageSource,
  RegulatoryInstrument,
  RelatedInstrumentItem,
} from '@/types/domain';

export const portalApi = {
  // Documents
  async listDocuments(): Promise<Document[]> {
    const { data } = await apiClient.get<{ documents: Document[] }>('/documents');
    return data.documents;
  },
  async listCategories(): Promise<DocumentCategory[]> {
    const { data } = await apiClient.get<{ categories: DocumentCategory[] }>('/documents/categories');
    return data.categories;
  },
  async getDocumentDetail(id: string): Promise<{
    document: Document;
    versions: DocumentVersion[];
    instruments: RegulatoryInstrument[];
  }> {
    const { data } = await apiClient.get(`/documents/${id}`);
    return data;
  },
  async getRelatedInstruments(id: string, asOfDate?: string): Promise<RelatedInstrumentItem[]> {
    const { data } = await apiClient.get<{ related: RelatedInstrumentItem[] }>(
      `/documents/${id}/related`,
      { params: asOfDate ? { asOfDate } : undefined },
    );
    return data.related;
  },
  async fetchDocumentFileBlob(id: string): Promise<{ blob: Blob; mimeType: string }> {
    const res = await apiClient.get(`/documents/${id}/file`, {
      responseType: 'blob',
    });
    return {
      blob: res.data as Blob,
      mimeType: (res.headers['content-type'] as string | undefined) ?? 'application/pdf',
    };
  },

  // Chat
  async createSession(payload: { title?: string; language?: LanguageCode }): Promise<ChatSession> {
    const { data } = await apiClient.post<{ session: ChatSession }>('/chat/sessions', payload);
    return data.session;
  },
  async listSessions(): Promise<ChatSession[]> {
    const { data } = await apiClient.get<{ sessions: ChatSession[] }>('/chat/sessions');
    return data.sessions;
  },
  async getSession(id: string): Promise<{
    session: ChatSession;
    messages: ChatMessage[];
    sources?: MessageSource[];
  }> {
    const { data } = await apiClient.get(`/chat/sessions/${id}`);
    return data;
  },
  async submitFeedback(
    sessionId: string,
    payload: { messageId: string; rating: FeedbackRating; comment?: string },
  ) {
    const { data } = await apiClient.post(`/chat/sessions/${sessionId}/feedback`, payload);
    return data;
  },
};
