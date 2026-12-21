import { Router, type RequestHandler } from 'express';
import type { IDatabaseAdapter, LanguageCode } from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';
import type { PermissionService } from '../services/permissionService.js';
import type { RegulatoryService } from '../services/regulatoryService.js';
import type { DocumentService } from '../services/documentService.js';
import type { DocumentContentService } from '../services/documentContentService.js';

export function createDocumentsRouter(deps: {
  db: IDatabaseAdapter;
  authenticate: RequestHandler;
  permissionService: PermissionService;
  regulatoryService: RegulatoryService;
  documentService: DocumentService;
  documentContentService?: DocumentContentService;
}): Router {
  const router = Router();
  const {
    db,
    authenticate,
    permissionService,
    regulatoryService,
    documentService,
    documentContentService,
  } = deps;

  router.use(authenticate);

  router.get('/', async (req, res, next) => {
    try {
      const documents = await permissionService.listAuthorizedDocuments(req.user!.id);
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  router.get('/categories', async (_req, res, next) => {
    try {
      const categories = await documentService.listCategories();
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', async (req, res, next) => {
    try {
      if (!documentContentService) {
        throw new AppError(503, 'CONTENT_SERVICE_UNAVAILABLE', 'Document content service not configured');
      }
      const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!query) {
        throw new AppError(400, 'INVALID_QUERY', 'Search query parameter "q" is required');
      }
      const categoryId =
        typeof req.query.categoryId === 'string' && req.query.categoryId.trim()
          ? req.query.categoryId.trim()
          : undefined;
      const rawLang = typeof req.query.language === 'string' ? req.query.language : undefined;
      const language: LanguageCode | undefined =
        rawLang === 'en' || rawLang === 'ml' || rawLang === 'mixed' ? rawLang : undefined;
      const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 30;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 30;

      const authorizedDocs = await permissionService.listAuthorizedDocuments(req.user!.id);
      const results = await documentContentService.searchAuthorizedDocuments(authorizedDocs, {
        query,
        categoryId,
        language,
        limit,
      });

      res.json({ query, totalMatches: results.length, results });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }
      const versions = await db.listDocumentVersions(doc.id);
      const instruments = await db.listRegulatoryInstruments({ documentId: doc.id });
      res.json({ document: doc, versions, instruments });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/versions', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }
      const versions = await db.listDocumentVersions(doc.id);
      res.json({ versions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/related', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }
      const authorizedIds = new Set(await permissionService.getAuthorizedDocumentIds(req.user!.id));
      const asOfDate =
        typeof req.query.asOfDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.asOfDate)
          ? req.query.asOfDate
          : undefined;

      const related = await regulatoryService.getRelatedInstrumentsForDocument(
        doc.id,
        authorizedIds,
        asOfDate,
      );
      res.json({ related });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/file', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }

      const { file, buffer } = await documentService.getLatestFileForDocument(doc.id);
      await db.createAuditLog({
        actorUserId: req.user!.id,
        action: 'document.file_access',
        resourceType: 'document',
        resourceId: doc.id,
        details: { fileId: file.id, filename: file.originalFilename },
        ipAddress: req.ip ?? null,
      });

      res.setHeader('Content-Type', file.mimeType);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${file.originalFilename.replace(/"/g, '')}"`,
      );
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/index', async (req, res, next) => {
    try {
      if (!documentContentService) {
        throw new AppError(503, 'CONTENT_SERVICE_UNAVAILABLE', 'Document content service not configured');
      }
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }
      const versionId =
        typeof req.query.versionId === 'string' && req.query.versionId.trim()
          ? req.query.versionId.trim()
          : undefined;

      const result = await documentContentService.getDocumentIndex(doc, versionId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id/content', async (req, res, next) => {
    try {
      if (!documentContentService) {
        throw new AppError(503, 'CONTENT_SERVICE_UNAVAILABLE', 'Document content service not configured');
      }
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const allowed = await permissionService.isDocumentAuthorized(req.user!.id, doc.id);
      if (!allowed) {
        throw new AppError(403, 'DOCUMENT_ACCESS_DENIED', 'Access to this document is denied');
      }
      const versionId =
        typeof req.query.versionId === 'string' && req.query.versionId.trim()
          ? req.query.versionId.trim()
          : undefined;

      const result = await documentContentService.getDigitalDocumentContent(doc, versionId);
      await db.createAuditLog({
        actorUserId: req.user!.id,
        action: 'document.content_access',
        resourceType: 'document',
        resourceId: doc.id,
        details: { versionId: result.version?.id ?? null, blockCount: result.stats.blockCount },
        ipAddress: req.ip ?? null,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
