import type {
  ChatMessage,
  ChatSession,
  FeedbackRating,
  IDatabaseAdapter,
  LanguageCode,
  MessageFeedback,
  MessageSource,
  RAGAnswerResponse,
  RetrievalQuery,
} from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';
import type { PermissionService } from './permissionService.js';

export interface IRAGRunner {
  answer(query: RetrievalQuery): Promise<RAGAnswerResponse>;
}

export interface HydratedMessageSource extends MessageSource {
  accessRevoked: boolean;
}

export interface HydratedChatMessage extends ChatMessage {
  sources: HydratedMessageSource[];
}

export class ChatService {
  constructor(
    private readonly db: IDatabaseAdapter,
    private readonly permissionService: PermissionService,
    private readonly ragRunner?: IRAGRunner,
  ) {}

  async createSession(
    userId: string,
    title?: string | null,
    language: LanguageCode = 'en',
  ): Promise<ChatSession> {
    return this.db.createChatSession({
      userId,
      title: title ?? 'New Conversation',
      language,
    });
  }

  async listSessions(userId: string): Promise<ChatSession[]> {
    return this.db.listChatSessionsByUser(userId);
  }

  async getSessionWithMessages(
    sessionId: string,
    userId: string,
  ): Promise<{ session: ChatSession; messages: HydratedChatMessage[] }> {
    const session = await this.db.getChatSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Chat session not found');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this chat session');
    }

    const authorizedDocIds = new Set(await this.permissionService.getAuthorizedDocumentIds(userId));
    const messages = await this.db.listChatMessages(sessionId);

    const hydrated: HydratedChatMessage[] = [];
    for (const msg of messages) {
      const rawSources = await this.db.listMessageSources(msg.id);
      const sources: HydratedMessageSource[] = rawSources.map((src) => {
        const allowed = authorizedDocIds.has(src.documentId);
        return {
          ...src,
          snippet: allowed ? src.snippet : '[Source access revoked]',
          accessRevoked: !allowed,
        };
      });
      hydrated.push({ ...msg, sources });
    }

    return { session, messages: hydrated };
  }

  async sendMessage(
    sessionId: string,
    userId: string,
    content: string,
    options: {
      language?: LanguageCode;
      asOfDate?: string;
      topK?: number;
    } = {},
  ): Promise<{
    userMessage: ChatMessage;
    assistantMessage: ChatMessage;
    sources: MessageSource[];
    ragResponse: RAGAnswerResponse;
  }> {
    const session = await this.db.getChatSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Chat session not found');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this chat session');
    }

    // Enforce per-account usage limits
    const user = await this.db.getUserById(userId);
    if (!user || user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is inactive or suspended');
    }
    if (user.usageLimitTokens !== null) {
      const usage = await this.db.listUsageRecords(userId);
      const totalUsed = usage.reduce((sum, r) => sum + r.totalTokens, 0);
      if (totalUsed >= user.usageLimitTokens) {
        throw new AppError(429, 'USAGE_LIMIT_EXCEEDED', 'Account token usage limit exceeded');
      }
    }

    if (!this.ragRunner) {
      throw new AppError(503, 'RAG_UNAVAILABLE', 'RAG engine is not configured');
    }

    const detectedLanguage: LanguageCode =
      options.language ?? (/[\u0D00-\u0D7F]/.test(content) ? 'ml' : session.language);

    const userMessage = await this.db.createChatMessage({
      sessionId,
      role: 'user',
      content,
      language: detectedLanguage,
      insufficientEvidence: false,
      modelUsed: null,
      tokensUsed: null,
    });

    const ragResponse = await this.ragRunner.answer({
      userId,
      queryText: content,
      queryLanguage: detectedLanguage,
      asOfDate: options.asOfDate,
      topK: options.topK ?? 6,
      includeRelatedInstruments: true,
    });

    const assistantMessage = await this.db.createChatMessage({
      sessionId,
      role: 'assistant',
      content: ragResponse.answer,
      language: ragResponse.language,
      insufficientEvidence: ragResponse.insufficientEvidence,
      modelUsed: ragResponse.modelUsed,
      tokensUsed: ragResponse.tokensUsed,
    });

    const sources =
      ragResponse.citations.length > 0
        ? await this.db.insertMessageSources(
            ragResponse.citations.map((c) => ({
              messageId: assistantMessage.id,
              documentId: c.documentId,
              documentVersionId: c.versionId,
              instrumentId: c.instrumentId,
              chunkId: c.chunkId,
              tableId: c.tableId,
              sectionRef: c.sectionRef,
              pageNumber: c.pageNumber,
              snippet: c.snippet,
              relevanceScore: c.score,
            })),
          )
        : [];

    await this.db.createUsageRecord({
      userId,
      chatSessionId: sessionId,
      modelName: ragResponse.modelUsed,
      promptTokens: Math.floor(ragResponse.tokensUsed * 0.7),
      completionTokens: Math.ceil(ragResponse.tokensUsed * 0.3),
      totalTokens: ragResponse.tokensUsed,
      estimatedCostUsd: Number(((ragResponse.tokensUsed / 1000) * 0.002).toFixed(6)),
    });

    return {
      userMessage,
      assistantMessage,
      sources,
      ragResponse,
    };
  }

  async submitFeedback(
    sessionId: string,
    messageId: string,
    userId: string,
    rating: FeedbackRating,
    comment?: string | null,
  ): Promise<MessageFeedback> {
    const session = await this.db.getChatSessionById(sessionId);
    if (!session) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Chat session not found');
    }
    if (session.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this chat session');
    }

    const messages = await this.db.listChatMessages(sessionId);
    const target = messages.find((m) => m.id === messageId);
    if (!target) {
      throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Chat message not found in session');
    }

    return this.db.createMessageFeedback({
      messageId,
      userId,
      rating,
      comment: comment ?? null,
    });
  }
}
