import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { IDatabaseAdapter, InstrumentType, UserRoleName } from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireRoles } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { AuthService } from '../services/authService.js';
import type { PermissionService } from '../services/permissionService.js';
import type { DocumentService } from '../services/documentService.js';
import type { RegulatoryService } from '../services/regulatoryService.js';
import {
  getActiveProviderSummary,
  sanitizeProviderForResponse,
} from '../services/aiProviderResolver.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'UNSUPPORTED_FILE_TYPE', `Unsupported file type: ${file.mimetype}`));
    }
  },
});

const createAccountSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(1).max(200),
  role: z.enum(['super_admin', 'admin', 'individual_user']).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  usageLimitTokens: z.number().int().positive().nullable().optional(),
});

const updateAccountSchema = z.object({
  fullName: z.string().min(1).max(200).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  usageLimitTokens: z.number().int().positive().nullable().optional(),
  role: z.enum(['super_admin', 'admin', 'individual_user']).optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6),
});

const createCategorySchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
});

const updateDocumentSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  categoryId: z.string().nullable().optional(),
  referenceNumber: z.string().nullable().optional(),
  issuingAuthority: z.string().nullable().optional(),
  language: z.enum(['en', 'ml', 'mixed']).optional(),
  defaultAccessPolicy: z.enum(['allow', 'deny']).optional(),
  isPlatformWide: z.boolean().optional(),
});

const createSeriesSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(1).max(50),
  jurisdiction: z.string().max(120).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
});

const createAmendmentSchema = z.object({
  seriesId: z.string().nullable().optional(),
  documentId: z.string().min(1),
  documentVersionId: z.string().nullable().optional(),
  targetInstrumentId: z.string().min(1),
  title: z.string().min(1).max(300),
  referenceNumber: z.string().nullable().optional(),
  issuingAuthority: z.string().nullable().optional(),
  publicationDate: z.string().nullable().optional(),
  effectiveFrom: z.string().nullable().optional(),
  effectiveTo: z.string().nullable().optional(),
  jurisdiction: z.string().nullable().optional(),
  applicabilityNotes: z.string().nullable().optional(),
  reviewStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  affectedProvisions: z
    .array(
      z.object({
        chapterRef: z.string().nullable().optional(),
        sectionRef: z.string().nullable().optional(),
        clauseRef: z.string().nullable().optional(),
        tableRef: z.string().nullable().optional(),
        operation: z.enum([
          'insert_provision',
          'replace_provision',
          'delete_provision',
          'modify_value',
          'add_exception',
          'clarify_provision',
        ]),
        summary: z.string().nullable().optional(),
        effectiveFrom: z.string().nullable().optional(),
        effectiveTo: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

const createAffectedProvisionSchema = z.object({
  targetInstrumentId: z.string().min(1),
  chapterRef: z.string().nullable().optional(),
  sectionRef: z.string().nullable().optional(),
  clauseRef: z.string().nullable().optional(),
  tableRef: z.string().nullable().optional(),
  operation: z.enum([
    'insert_provision',
    'replace_provision',
    'delete_provision',
    'modify_value',
    'add_exception',
    'clarify_provision',
  ]),
  summary: z.string().nullable().optional(),
  effectiveFrom: z.string().nullable().optional(),
  effectiveTo: z.string().nullable().optional(),
});

const createSpecialOrderSchema = z.object({
  seriesId: z.string().nullable().optional(),
  documentId: z.string().min(1),
  documentVersionId: z.string().nullable().optional(),
  title: z.string().min(1).max(300),
  referenceNumber: z.string().nullable().optional(),
  issuingAuthority: z.string().nullable().optional(),
  publicationDate: z.string().nullable().optional(),
  effectiveFrom: z.string().nullable().optional(),
  effectiveTo: z.string().nullable().optional(),
  supersessionDate: z.string().nullable().optional(),
  jurisdiction: z.string().nullable().optional(),
  applicabilityNotes: z.string().nullable().optional(),
  reviewStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  targetInstrumentIds: z.array(z.string().min(1)).optional(),
  applicability: z
    .array(
      z.object({
        category: z.string().nullable().optional(),
        jurisdiction: z.string().nullable().optional(),
        conditionText: z.string().min(1),
        effectiveFrom: z.string().nullable().optional(),
        effectiveTo: z.string().nullable().optional(),
      }),
    )
    .optional(),
});

const createRelationshipSchema = z.object({
  sourceInstrumentId: z.string().min(1),
  targetInstrumentId: z.string().min(1),
  relationshipType: z.enum([
    'amends',
    'supersedes',
    'superseded_by',
    'applies_to',
    'clarifies',
    'depends_on',
  ]),
  description: z.string().nullable().optional(),
  effectiveFrom: z.string().nullable().optional(),
  effectiveTo: z.string().nullable().optional(),
});

const upsertPermissionSchema = z.object({
  documentId: z.string().min(1),
  userId: z.string().nullable().optional(),
  effect: z.enum(['allow', 'deny']),
  isGlobalPlatformWide: z.boolean().optional(),
  reason: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
});

const upsertProviderSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  providerType: z.enum(['mock', 'openai', 'anthropic', 'google', 'custom']),
  baseUrl: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  config: z.record(z.unknown()).optional(),
});

const upsertModelSchema = z.object({
  id: z.string().optional(),
  providerId: z.string().min(1),
  modelName: z.string().min(1),
  capability: z.enum(['chat', 'embedding', 'rerank', 'ocr']),
  dimensions: z.number().int().positive().nullable().optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const updateSystemSettingSchema = z.object({
  key: z.string().min(1),
  value: z.unknown(),
  description: z.string().nullable().optional(),
});

export function createAdminRouter(deps: {
  db: IDatabaseAdapter;
  authenticate: RequestHandler;
  authService: AuthService;
  permissionService: PermissionService;
  documentService: DocumentService;
  regulatoryService: RegulatoryService;
}): Router {
  const router = Router();
  const {
    db,
    authenticate,
    authService,
    permissionService,
    documentService,
    regulatoryService,
  } = deps;

  router.use(authenticate, requireRoles('super_admin', 'admin'));

  // --------------------------------------------------------------------------
  // Accounts
  // --------------------------------------------------------------------------
  router.get('/accounts', async (_req, res, next) => {
    try {
      const users = await db.listUsers();
      const accounts = await Promise.all(
        users.map(async (u) => {
          const roles = await db.getUserRoles(u.id);
          const { passwordHash: _ph, ...safe } = u;
          return { ...safe, roles };
        }),
      );
      res.json({ accounts });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/accounts',
    validateBody(createAccountSchema),
    async (req, res, next) => {
      try {
        const result = await authService.createAccount(
          req.body,
          req.user!.id,
          { ipAddress: req.ip ?? null },
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/accounts/:id',
    validateBody(updateAccountSchema),
    async (req, res, next) => {
      try {
        const result = await authService.updateAccount(
          req.params.id,
          req.body,
          req.user!.id,
          { ipAddress: req.ip ?? null },
        );
        res.json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/accounts/:id/reset-password',
    validateBody(resetPasswordSchema),
    async (req, res, next) => {
      try {
        await authService.resetPassword(
          req.params.id,
          req.body.newPassword,
          req.user!.id,
          { ipAddress: req.ip ?? null },
        );
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  // --------------------------------------------------------------------------
  // Categories
  // --------------------------------------------------------------------------
  router.get('/categories', async (_req, res, next) => {
    try {
      const categories = await documentService.listCategories();
      res.json({ categories });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/categories',
    validateBody(createCategorySchema),
    async (req, res, next) => {
      try {
        const category = await documentService.createCategory(
          req.body.name,
          req.body.slug,
          req.body.description,
        );
        res.status(201).json({ category });
      } catch (err) {
        next(err);
      }
    },
  );

  // --------------------------------------------------------------------------
  // Documents
  // --------------------------------------------------------------------------
  router.get('/documents', async (_req, res, next) => {
    try {
      const documents = await db.listDocuments();
      res.json({ documents });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents', upload.single('file'), async (req, res, next) => {
    try {
      const file = req.file;
      let filePayload: { buffer: Buffer; originalname: string; mimetype: string } | null = null;

      if (file) {
        filePayload = {
          buffer: file.buffer,
          originalname: file.originalname,
          mimetype: file.mimetype,
        };
      } else if (typeof req.body.content === 'string') {
        filePayload = {
          buffer: Buffer.from(req.body.content, 'utf-8'),
          originalname: req.body.filename ?? 'document.txt',
          mimetype: req.body.mimeType ?? 'text/plain',
        };
      } else if (typeof req.body.base64Content === 'string') {
        filePayload = {
          buffer: Buffer.from(req.body.base64Content, 'base64'),
          originalname: req.body.filename ?? 'document.pdf',
          mimetype: req.body.mimeType ?? 'application/pdf',
        };
      }

      if (!filePayload) {
        throw new AppError(400, 'FILE_REQUIRED', 'A document file or content payload is required');
      }

      const title = typeof req.body.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : filePayload.originalname;

      const autoPublish =
        req.body.autoPublish === true || req.body.autoPublish === 'true';
      const isPlatformWide =
        req.body.isPlatformWide === true || req.body.isPlatformWide === 'true';

      const result = await documentService.uploadDocument(
        {
          title,
          categoryId: req.body.categoryId ?? null,
          referenceNumber: req.body.referenceNumber ?? null,
          issuingAuthority: req.body.issuingAuthority ?? null,
          language: req.body.language ?? 'en',
          defaultAccessPolicy: req.body.defaultAccessPolicy,
          isPlatformWide,
          versionNumber: req.body.versionNumber ?? '1.0',
          publicationDate: req.body.publicationDate ?? null,
          effectiveFrom: req.body.effectiveFrom ?? null,
          effectiveTo: req.body.effectiveTo ?? null,
          notes: req.body.notes ?? null,
          instrumentId: req.body.instrumentId ?? null,
          autoPublish,
          file: filePayload,
        },
        req.user!.id,
        req.ip ?? null,
      );

      // Optionally create a regulatory instrument record alongside the upload
      let instrument = null;
      if (req.body.instrumentType) {
        instrument = await regulatoryService.createInstrument(
          {
            seriesId: req.body.seriesId ?? null,
            documentId: result.document.id,
            documentVersionId: result.version.id,
            instrumentType: req.body.instrumentType as InstrumentType,
            title: result.document.title,
            referenceNumber: result.document.referenceNumber,
            issuingAuthority: result.document.issuingAuthority,
            publicationDate: result.version.publicationDate,
            effectiveFrom: result.version.effectiveFrom,
            effectiveTo: result.version.effectiveTo,
            jurisdiction: req.body.jurisdiction ?? null,
            reviewStatus: autoPublish ? 'approved' : 'pending',
          },
          req.user!.id,
        );
      }

      res.status(201).json({ ...result, ...(instrument ? { instrument } : {}) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const versions = await db.listDocumentVersions(doc.id);
      const instruments = await db.listRegulatoryInstruments({ documentId: doc.id });
      const jobs = await db.listProcessingJobs(doc.id);
      res.json({ document: doc, versions, instruments, jobs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/file', async (req, res, next) => {
    try {
      const doc = await db.getDocumentById(req.params.id);
      if (!doc) {
        throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
      }
      const { file, buffer } = await documentService.getLatestFileForDocument(doc.id);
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

  router.get('/documents/:id/chunks', async (req, res, next) => {
    try {
      const chunks = await db.listDocumentChunksByDocument(req.params.id);
      res.json({ chunks });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id/tables', async (req, res, next) => {
    try {
      const versions = await db.listDocumentVersions(req.params.id);
      const latestVersion = versions[versions.length - 1];
      if (!latestVersion) {
        res.json({ tables: [] });
        return;
      }
      const tables = await db.listDocumentTablesByVersion(latestVersion.id);
      res.json({ tables });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/documents/:id',
    validateBody(updateDocumentSchema),
    async (req, res, next) => {
      try {
        const document = await documentService.updateDocumentMetadata(
          req.params.id,
          req.body,
          req.user!.id,
          req.ip ?? null,
        );
        res.json({ document });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/documents/:id/publish', async (req, res, next) => {
    try {
      const document = await documentService.setDocumentStatus(
        req.params.id,
        'published',
        req.user!.id,
        req.ip ?? null,
      );
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/unpublish', async (req, res, next) => {
    try {
      const document = await documentService.setDocumentStatus(
        req.params.id,
        'draft',
        req.user!.id,
        req.ip ?? null,
      );
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/archive', async (req, res, next) => {
    try {
      const document = await documentService.setDocumentStatus(
        req.params.id,
        'archived',
        req.user!.id,
        req.ip ?? null,
      );
      res.json({ document });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/reprocess', async (req, res, next) => {
    try {
      const result = await documentService.reprocessDocumentVersion(
        req.params.id,
        req.body?.versionId,
        req.user!.id,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // --------------------------------------------------------------------------
  // Document Versions
  // --------------------------------------------------------------------------
  router.get('/document-versions', async (req, res, next) => {
    try {
      const documentId = req.query.documentId;
      if (typeof documentId !== 'string' || !documentId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'documentId query parameter is required');
      }
      const versions = await db.listDocumentVersions(documentId);
      res.json({ versions });
    } catch (err) {
      next(err);
    }
  });

  router.post('/document-versions', upload.single('file'), async (req, res, next) => {
    try {
      const documentId = req.body.documentId;
      if (typeof documentId !== 'string' || !documentId) {
        throw new AppError(400, 'VALIDATION_ERROR', 'documentId is required');
      }

      let filePayload: { buffer: Buffer; originalname: string; mimetype: string } | null = null;
      if (req.file) {
        filePayload = {
          buffer: req.file.buffer,
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
        };
      } else if (typeof req.body.content === 'string') {
        filePayload = {
          buffer: Buffer.from(req.body.content, 'utf-8'),
          originalname: req.body.filename ?? 'version.txt',
          mimetype: req.body.mimeType ?? 'text/plain',
        };
      }

      if (!filePayload) {
        throw new AppError(400, 'FILE_REQUIRED', 'File or content payload is required');
      }

      const result = await documentService.addDocumentVersion(
        documentId,
        {
          versionNumber: req.body.versionNumber ?? '2.0',
          publicationDate: req.body.publicationDate ?? null,
          effectiveFrom: req.body.effectiveFrom ?? null,
          effectiveTo: req.body.effectiveTo ?? null,
          notes: req.body.notes ?? null,
          autoPublish: req.body.autoPublish === true || req.body.autoPublish === 'true',
          file: filePayload,
        },
        req.user!.id,
        req.ip ?? null,
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/document-versions/:id/approve', async (req, res, next) => {
    try {
      const version = await documentService.approveVersion(
        req.params.id,
        req.user!.id,
        req.ip ?? null,
      );
      res.json({ version });
    } catch (err) {
      next(err);
    }
  });

  // --------------------------------------------------------------------------
  // Regulatory Series, Amendments, Special Orders, Relationships
  // --------------------------------------------------------------------------
  router.get('/regulatory-series', async (_req, res, next) => {
    try {
      const series = await regulatoryService.listSeries();
      res.json({ series });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/regulatory-series',
    validateBody(createSeriesSchema),
    async (req, res, next) => {
      try {
        const series = await regulatoryService.createSeries(req.body, req.user!.id);
        res.status(201).json({ series });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/regulatory-series/:id/timeline', async (req, res, next) => {
    try {
      const asOfDate =
        typeof req.query.asOfDate === 'string' ? req.query.asOfDate : undefined;
      const timeline = await regulatoryService.getRegulatoryTimeline(
        req.params.id,
        asOfDate,
      );
      res.json({ timeline });
    } catch (err) {
      next(err);
    }
  });

  router.get('/amendments', async (_req, res, next) => {
    try {
      const amendments = await regulatoryService.listInstruments({
        instrumentType: 'amendment',
      });
      res.json({ amendments });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/amendments',
    validateBody(createAmendmentSchema),
    async (req, res, next) => {
      try {
        const amendment = await regulatoryService.createInstrument(
          {
            seriesId: req.body.seriesId ?? null,
            documentId: req.body.documentId,
            documentVersionId: req.body.documentVersionId ?? null,
            instrumentType: 'amendment',
            title: req.body.title,
            referenceNumber: req.body.referenceNumber ?? null,
            issuingAuthority: req.body.issuingAuthority ?? null,
            publicationDate: req.body.publicationDate ?? null,
            effectiveFrom: req.body.effectiveFrom ?? null,
            effectiveTo: req.body.effectiveTo ?? null,
            jurisdiction: req.body.jurisdiction ?? null,
            applicabilityNotes: req.body.applicabilityNotes ?? null,
            reviewStatus: req.body.reviewStatus ?? 'approved',
          },
          req.user!.id,
        );

        const relationship = await regulatoryService.createRelationship(
          {
            sourceInstrumentId: amendment.id,
            targetInstrumentId: req.body.targetInstrumentId,
            relationshipType: 'amends',
            effectiveFrom: req.body.effectiveFrom ?? null,
            effectiveTo: req.body.effectiveTo ?? null,
          },
          req.user!.id,
        );

        const affectedProvisions = [];
        if (Array.isArray(req.body.affectedProvisions)) {
          for (const ap of req.body.affectedProvisions) {
            const created = await regulatoryService.addAffectedProvision(
              {
                amendmentInstrumentId: amendment.id,
                targetInstrumentId: req.body.targetInstrumentId,
                chapterRef: ap.chapterRef ?? null,
                sectionRef: ap.sectionRef ?? null,
                clauseRef: ap.clauseRef ?? null,
                tableRef: ap.tableRef ?? null,
                operation: ap.operation,
                summary: ap.summary ?? null,
                effectiveFrom: ap.effectiveFrom ?? req.body.effectiveFrom ?? null,
                effectiveTo: ap.effectiveTo ?? req.body.effectiveTo ?? null,
              },
              req.user!.id,
            );
            affectedProvisions.push(created);
          }
        }

        res.status(201).json({ amendment, relationship, affectedProvisions });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/amendments/:id/affected-provisions',
    validateBody(createAffectedProvisionSchema),
    async (req, res, next) => {
      try {
        const affectedProvision = await regulatoryService.addAffectedProvision(
          {
            amendmentInstrumentId: req.params.id,
            ...req.body,
          },
          req.user!.id,
        );
        res.status(201).json({ affectedProvision });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/special-orders', async (_req, res, next) => {
    try {
      const specialOrders = await regulatoryService.listInstruments({
        instrumentType: 'special_order',
      });
      res.json({ specialOrders });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/special-orders',
    validateBody(createSpecialOrderSchema),
    async (req, res, next) => {
      try {
        const specialOrder = await regulatoryService.createInstrument(
          {
            seriesId: req.body.seriesId ?? null,
            documentId: req.body.documentId,
            documentVersionId: req.body.documentVersionId ?? null,
            instrumentType: 'special_order',
            title: req.body.title,
            referenceNumber: req.body.referenceNumber ?? null,
            issuingAuthority: req.body.issuingAuthority ?? null,
            publicationDate: req.body.publicationDate ?? null,
            effectiveFrom: req.body.effectiveFrom ?? null,
            effectiveTo: req.body.effectiveTo ?? null,
            supersessionDate: req.body.supersessionDate ?? null,
            jurisdiction: req.body.jurisdiction ?? null,
            applicabilityNotes: req.body.applicabilityNotes ?? null,
            reviewStatus: req.body.reviewStatus ?? 'approved',
          },
          req.user!.id,
        );

        const relationships = [];
        if (Array.isArray(req.body.targetInstrumentIds)) {
          for (const targetId of req.body.targetInstrumentIds) {
            const rel = await regulatoryService.createRelationship(
              {
                sourceInstrumentId: specialOrder.id,
                targetInstrumentId: targetId,
                relationshipType: 'applies_to',
                effectiveFrom: req.body.effectiveFrom ?? null,
                effectiveTo: req.body.effectiveTo ?? null,
              },
              req.user!.id,
            );
            relationships.push(rel);
          }
        }

        const applicability = [];
        if (Array.isArray(req.body.applicability)) {
          for (const app of req.body.applicability) {
            const created = await regulatoryService.addApplicability({
              instrumentId: specialOrder.id,
              ...app,
            });
            applicability.push(created);
          }
        }

        res.status(201).json({ specialOrder, relationships, applicability });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/special-orders/:id/link',
    validateBody(
      z.object({
        targetInstrumentId: z.string().min(1),
        relationshipType: z
          .enum(['amends', 'supersedes', 'superseded_by', 'applies_to', 'clarifies', 'depends_on'])
          .optional(),
        description: z.string().nullable().optional(),
      }),
    ),
    async (req, res, next) => {
      try {
        const relationship = await regulatoryService.createRelationship(
          {
            sourceInstrumentId: req.params.id,
            targetInstrumentId: req.body.targetInstrumentId,
            relationshipType: req.body.relationshipType ?? 'applies_to',
            description: req.body.description ?? null,
          },
          req.user!.id,
        );
        res.status(201).json({ relationship });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/relationships', async (req, res, next) => {
    try {
      const instrumentId =
        typeof req.query.instrumentId === 'string' ? req.query.instrumentId : undefined;
      const relationships = await db.listInstrumentRelationships(instrumentId);
      res.json({ relationships });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/relationships',
    validateBody(createRelationshipSchema),
    async (req, res, next) => {
      try {
        const relationship = await regulatoryService.createRelationship(
          req.body,
          req.user!.id,
        );
        res.status(201).json({ relationship });
      } catch (err) {
        next(err);
      }
    },
  );

  // --------------------------------------------------------------------------
  // Document Permissions
  // --------------------------------------------------------------------------
  router.get('/document-permissions', async (req, res, next) => {
    try {
      const documentId =
        typeof req.query.documentId === 'string' ? req.query.documentId : undefined;
      const userId =
        typeof req.query.userId === 'string' ? req.query.userId : undefined;
      const permissions = await db.listDocumentPermissions({ documentId, userId });
      res.json({ permissions });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/document-permissions',
    validateBody(upsertPermissionSchema),
    async (req, res, next) => {
      try {
        const permission = await permissionService.setPermission(
          {
            documentId: req.body.documentId,
            userId: req.body.userId ?? null,
            effect: req.body.effect,
            isGlobalPlatformWide: req.body.isGlobalPlatformWide,
            reason: req.body.reason ?? null,
            expiresAt: req.body.expiresAt ?? null,
          },
          req.user!.id,
          req.ip ?? null,
        );
        res.status(201).json({ permission });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/document-permissions/:id', async (req, res, next) => {
    try {
      await permissionService.revokePermission(
        req.params.id,
        req.user!.id,
        req.ip ?? null,
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  // --------------------------------------------------------------------------
  // Processing Jobs
  // --------------------------------------------------------------------------
  router.get('/processing-jobs', async (req, res, next) => {
    try {
      const documentId =
        typeof req.query.documentId === 'string' ? req.query.documentId : undefined;
      const jobs = await documentService.listProcessingJobs(documentId);
      res.json({ jobs });
    } catch (err) {
      next(err);
    }
  });

  router.get('/processing-jobs/:id', async (req, res, next) => {
    try {
      const job = await db.getProcessingJobById(req.params.id);
      if (!job) {
        throw new AppError(404, 'JOB_NOT_FOUND', 'Processing job not found');
      }
      res.json({ job });
    } catch (err) {
      next(err);
    }
  });

  router.post('/processing-jobs/:id/retry', async (req, res, next) => {
    try {
      const result = await documentService.retryProcessingJob(
        req.params.id,
        req.user!.id,
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // --------------------------------------------------------------------------
  // AI Settings & System Settings
  // --------------------------------------------------------------------------
  router.get('/ai-settings', async (_req, res, next) => {
    try {
      const [rawProviders, models, defaultPolicy, activeSummary] = await Promise.all([
        db.listAIProviders(),
        db.listAIModels(),
        db.getSystemSetting('default_document_access_policy'),
        getActiveProviderSummary(db),
      ]);
      res.json({
        providers: rawProviders.map(sanitizeProviderForResponse),
        models,
        defaultDocumentAccessPolicy: defaultPolicy?.value ?? 'deny',
        activeSummary,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/ai-settings/providers',
    validateBody(upsertProviderSchema),
    async (req, res, next) => {
      try {
        const existingProviders = await db.listAIProviders();
        const existing = req.body.id
          ? existingProviders.find((p) => p.id === req.body.id)
          : existingProviders.find((p) => p.providerType === req.body.providerType && p.name === req.body.name);

        const incomingConfig = { ...(req.body.config ?? {}) } as Record<string, unknown>;
        const existingKey =
          typeof existing?.config?.apiKey === 'string' ? existing.config.apiKey : undefined;

        if (incomingConfig.clearApiKey === true) {
          delete incomingConfig.apiKey;
          delete incomingConfig.clearApiKey;
        } else if (
          (typeof incomingConfig.apiKey !== 'string' || !incomingConfig.apiKey.trim()) &&
          existingKey
        ) {
          incomingConfig.apiKey = existingKey;
        }

        const mergedConfig = {
          ...(existing?.config ?? {}),
          ...incomingConfig,
        };
        if (req.body.config?.clearApiKey === true) {
          delete mergedConfig.apiKey;
          delete mergedConfig.clearApiKey;
        }

        const provider = await db.upsertAIProvider({
          id: req.body.id ?? existing?.id,
          name: req.body.name,
          providerType: req.body.providerType,
          baseUrl: req.body.baseUrl ?? null,
          isActive: req.body.isActive ?? true,
          config: mergedConfig,
        });
        res.status(201).json({ provider: sanitizeProviderForResponse(provider) });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/ai-settings/models',
    validateBody(upsertModelSchema),
    async (req, res, next) => {
      try {
        const model = await db.upsertAIModel({
          id: req.body.id,
          providerId: req.body.providerId,
          modelName: req.body.modelName,
          capability: req.body.capability,
          dimensions: req.body.dimensions ?? null,
          isDefault: req.body.isDefault ?? false,
          isActive: req.body.isActive ?? true,
        });
        res.status(201).json({ model });
      } catch (err) {
        next(err);
      }
    },
  );

  router.put(
    '/ai-settings/system',
    validateBody(updateSystemSettingSchema),
    async (req, res, next) => {
      try {
        const setting = await db.setSystemSetting(
          req.body.key,
          req.body.value,
          req.body.description ?? undefined,
          req.user!.id,
        );
        res.json({ setting });
      } catch (err) {
        next(err);
      }
    },
  );

  // --------------------------------------------------------------------------
  // Analytics & Audit Logs
  // --------------------------------------------------------------------------
  router.get('/analytics', async (req, res, next) => {
    try {
      const [users, documents, jobs, usageRecords, auditLogs] = await Promise.all([
        db.listUsers(),
        db.listDocuments(),
        db.listProcessingJobs(),
        db.listUsageRecords(),
        db.listAuditLogs(typeof req.query.auditLimit === 'string' ? Number(req.query.auditLimit) : 100),
      ]);

      const totalTokens = usageRecords.reduce((sum, r) => sum + r.totalTokens, 0);
      const totalEstimatedCostUsd = Number(
        usageRecords.reduce((sum, r) => sum + r.estimatedCostUsd, 0).toFixed(6),
      );

      res.json({
        summary: {
          totalUsers: users.length,
          activeUsers: users.filter((u) => u.status === 'active').length,
          totalDocuments: documents.length,
          publishedDocuments: documents.filter((d) => d.status === 'published').length,
          processingJobs: {
            total: jobs.length,
            published: jobs.filter((j) => j.status === 'published').length,
            failed: jobs.filter((j) => j.status === 'failed').length,
          },
          usage: {
            totalRequests: usageRecords.length,
            totalTokens,
            totalEstimatedCostUsd,
          },
        },
        auditLogs,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit-logs', async (req, res, next) => {
    try {
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 100;
      const auditLogs = await db.listAuditLogs(Number.isFinite(limit) ? limit : 100);
      res.json({ auditLogs });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
