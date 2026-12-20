export type UserRoleName = 'super_admin' | 'admin' | 'individual_user';
export type AccountStatus = 'active' | 'inactive' | 'suspended';
export type LanguageCode = 'en' | 'ml' | 'mixed';
export type FeedbackRating = 'helpful' | 'unhelpful';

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

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: UserRoleName[];
  status: AccountStatus;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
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
  isPlatformWide: boolean;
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
  jurisdiction: string | null;
  applicabilityNotes: string | null;
  reviewStatus: 'pending' | 'approved' | 'rejected';
}

export interface RelatedInstrumentItem {
  instrument: RegulatoryInstrument;
  relationshipType?: string;
  description?: string | null;
  isEffectiveOnDate?: boolean;
}

export interface ChatSession {
  id: string;
  userId: string;
  title: string | null;
  language: LanguageCode;
  createdAt: string;
  updatedAt: string;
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

export interface CitationItem {
  documentId: string;
  documentTitle?: string;
  documentVersionId?: string;
  versionNumber?: string;
  sectionRef?: string | null;
  pageNumber?: number | null;
  snippet: string;
  relevanceScore?: number;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  language: LanguageCode;
  insufficientEvidence: boolean;
  modelUsed: string | null;
  tokensUsed: number | null;
  createdAt: string;
  sources?: MessageSource[];
  citations?: CitationItem[];
  feedback?: FeedbackRating | null;
}
