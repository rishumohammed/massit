import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { IDatabaseAdapter } from './types/domain.js';
import { getConfig } from './config/env.js';
import { IngestionPipeline } from './ingestion/index.js';
import { RAGService } from './rag/index.js';
import {
  DynamicChatProvider,
  DynamicEmbeddingProvider,
  DynamicOCRProvider,
} from './services/aiProviderResolver.js';
import { createAuthenticateMiddleware } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRateLimiter } from './middleware/rateLimit.js';
import { AuthService } from './services/authService.js';
import { ChatService, type IRAGRunner } from './services/chatService.js';
import { DocumentContentService } from './services/documentContentService.js';
import { DocumentService, type IIngestionRunner } from './services/documentService.js';
import { PermissionService } from './services/permissionService.js';
import { createJobQueueAdapter, type IJobQueueAdapter } from './services/queueAdapter.js';
import { RegulatoryService } from './services/regulatoryService.js';
import { createStorageAdapter, type IObjectStorageAdapter } from './services/storageAdapter.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createChatRouter } from './routes/chat.js';
import { createDocumentsRouter } from './routes/documents.js';

export interface AppDependencies {
  db: IDatabaseAdapter;
  jwtSecret?: string;
  accessTokenTtlSeconds?: number;
  refreshTokenTtlDays?: number;
  storageDir?: string;
  storageAdapter?: IObjectStorageAdapter;
  queueAdapter?: IJobQueueAdapter;
  ingestionRunner?: IIngestionRunner;
  ragRunner?: IRAGRunner;
  corsOrigin?: string | string[] | boolean;
  disableRateLimit?: boolean;
  rateLimitMax?: number;
}

function resolveCorsOrigin(
  configured?: string | string[] | boolean,
): string | string[] | boolean {
  if (configured === undefined) return '*';
  if (typeof configured === 'string' && configured.includes(',')) {
    return configured.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return configured;
}

export function createApp(deps: AppDependencies): Express {
  const cfg = getConfig();
  const jwtSecret = deps.jwtSecret ?? cfg.JWT_ACCESS_SECRET;

  const storageAdapter =
    deps.storageAdapter ??
    createStorageAdapter({
      driver: cfg.STORAGE_DRIVER,
      localDir: deps.storageDir ?? cfg.UPLOAD_DIR,
    });
  const queueAdapter = deps.queueAdapter ?? createJobQueueAdapter(cfg.REDIS_URL);

  const authService = new AuthService(deps.db, {
    jwtSecret,
    accessTokenTtlSeconds: deps.accessTokenTtlSeconds ?? 900,
    refreshTokenTtlDays: deps.refreshTokenTtlDays ?? 7,
  });
  const permissionService = new PermissionService(deps.db);
  const regulatoryService = new RegulatoryService(deps.db);

  const embeddingProvider = new DynamicEmbeddingProvider(deps.db);
  const ocrProvider = new DynamicOCRProvider(deps.db);
  const chatProvider = new DynamicChatProvider(deps.db);

  const ingestionRunner =
    deps.ingestionRunner ??
    new IngestionPipeline({
      db: deps.db,
      embeddingProvider,
      ocrProvider,
    });
  const documentService = new DocumentService(deps.db, {
    storageDir: deps.storageDir ?? cfg.UPLOAD_DIR,
    storageAdapter,
    ingestionRunner,
  });
  const documentContentService = new DocumentContentService(deps.db);
  const ragRunner =
    deps.ragRunner ??
    new RAGService({
      db: deps.db,
      embeddingProvider,
      chatProvider,
    });
  const chatService = new ChatService(deps.db, permissionService, ragRunner);

  const authenticate = createAuthenticateMiddleware(deps.db, jwtSecret);

  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin: resolveCorsOrigin(deps.corsOrigin ?? cfg.CORS_ORIGIN),
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (!deps.disableRateLimit && (cfg.NODE_ENV !== 'test' || deps.rateLimitMax !== undefined)) {
    app.use('/api', createApiRateLimiter(deps.rateLimitMax));
  }

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      dbMode: deps.db.mode,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await deps.db.listDocumentCategories();
      res.json({
        status: 'ready',
        checks: {
          db: 'ok',
          dbMode: deps.db.mode,
          storage: storageAdapter.driver,
          queue: queueAdapter.mode,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'not_ready',
        error: err instanceof Error ? err.message : 'Readiness check failed',
      });
    }
  });

  app.use('/api/v1/auth', createAuthRouter(authService, authenticate));
  app.use(
    '/api/v1/documents',
    createDocumentsRouter({
      db: deps.db,
      authenticate,
      permissionService,
      regulatoryService,
      documentService,
      documentContentService,
    }),
  );
  app.use('/api/v1/chat', createChatRouter(chatService, authenticate));
  app.use(
    '/api/v1/admin',
    createAdminRouter({
      db: deps.db,
      authenticate,
      authService,
      permissionService,
      documentService,
      regulatoryService,
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.locals.services = {
    authService,
    permissionService,
    regulatoryService,
    documentService,
    chatService,
  };

  return app;
}
