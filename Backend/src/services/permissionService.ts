import type {
  Document,
  DocumentPermission,
  IDatabaseAdapter,
  PermissionEffect,
} from '../types/domain.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Backend-enforced document permission service (Section 3.2 & 3.3).
 *
 * Precedence rules:
 * 1. User must exist and have status === 'active'.
 * 2. Document must exist and have status === 'published' (for end-user access).
 * 3. Active (non-expired) explicit user-level 'deny' ALWAYS denies access,
 *    even if the document is platform-wide or has defaultAccessPolicy === 'allow'.
 * 4. Active (non-expired) explicit user-level 'allow' grants access.
 * 5. Active global platform-wide permission or document.isPlatformWide grants access.
 * 6. Otherwise, fall back to document.defaultAccessPolicy ('allow' | 'deny').
 *
 * IMPORTANT: Granting access to a principal regulation NEVER auto-grants access
 * to related amendments or special orders; each document is evaluated independently.
 */
export class PermissionService {
  constructor(private readonly db: IDatabaseAdapter) {}

  private isPermissionActive(perm: DocumentPermission, nowMs: number): boolean {
    if (!perm.expiresAt) return true;
    return new Date(perm.expiresAt).getTime() > nowMs;
  }

  async isDocumentAuthorized(userId: string, documentId: string): Promise<boolean> {
    const user = await this.db.getUserById(userId);
    if (!user || user.status !== 'active') {
      return false;
    }

    const doc = await this.db.getDocumentById(documentId);
    if (!doc || doc.status !== 'published') {
      return false;
    }

    const perms = await this.db.listDocumentPermissions({ documentId });
    const nowMs = Date.now();

    const userPerms = perms.filter(
      (p) => !p.isGlobalPlatformWide && p.userId === userId && this.isPermissionActive(p, nowMs),
    );

    if (userPerms.some((p) => p.effect === 'deny')) {
      return false;
    }
    if (userPerms.some((p) => p.effect === 'allow')) {
      return true;
    }

    const globalAllow = perms.some(
      (p) => p.isGlobalPlatformWide && p.effect === 'allow' && this.isPermissionActive(p, nowMs),
    );
    if (doc.isPlatformWide || globalAllow) {
      return true;
    }

    return doc.defaultAccessPolicy === 'allow';
  }

  async getAuthorizedDocumentIds(userId: string): Promise<string[]> {
    const user = await this.db.getUserById(userId);
    if (!user || user.status !== 'active') {
      return [];
    }

    const docs = await this.db.listDocuments();
    const publishedDocs = docs.filter((d) => d.status === 'published');
    if (publishedDocs.length === 0) {
      return [];
    }

    const allPerms = await this.db.listDocumentPermissions();
    const nowMs = Date.now();
    const authorizedIds: string[] = [];

    for (const doc of publishedDocs) {
      const docPerms = allPerms.filter(
        (p) => p.documentId === doc.id && this.isPermissionActive(p, nowMs),
      );
      const userPerms = docPerms.filter((p) => !p.isGlobalPlatformWide && p.userId === userId);

      if (userPerms.some((p) => p.effect === 'deny')) {
        continue;
      }
      if (userPerms.some((p) => p.effect === 'allow')) {
        authorizedIds.push(doc.id);
        continue;
      }

      const globalAllow = docPerms.some((p) => p.isGlobalPlatformWide && p.effect === 'allow');
      if (doc.isPlatformWide || globalAllow) {
        authorizedIds.push(doc.id);
        continue;
      }

      if (doc.defaultAccessPolicy === 'allow') {
        authorizedIds.push(doc.id);
      }
    }

    return authorizedIds;
  }

  async listAuthorizedDocuments(userId: string): Promise<Document[]> {
    const authorizedIds = new Set(await this.getAuthorizedDocumentIds(userId));
    const docs = await this.db.listDocuments();
    return docs.filter((d) => authorizedIds.has(d.id));
  }

  async setPermission(
    input: {
      documentId: string;
      userId: string | null;
      effect: PermissionEffect;
      isGlobalPlatformWide?: boolean;
      reason?: string | null;
      expiresAt?: string | null;
    },
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<DocumentPermission> {
    const doc = await this.db.getDocumentById(input.documentId);
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    }

    const isGlobal = Boolean(input.isGlobalPlatformWide);
    if (!isGlobal && !input.userId) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'userId is required for non-platform-wide permissions',
      );
    }

    if (input.userId) {
      const targetUser = await this.db.getUserById(input.userId);
      if (!targetUser) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
      }
    }

    const permission = await this.db.upsertDocumentPermission({
      documentId: input.documentId,
      userId: isGlobal ? null : input.userId,
      effect: input.effect,
      isGlobalPlatformWide: isGlobal,
      grantedBy: actorUserId,
      reason: input.reason ?? null,
      expiresAt: input.expiresAt ?? null,
    });

    await this.db.createAuditLog({
      actorUserId,
      action: `permission.${input.effect}`,
      resourceType: 'document_permission',
      resourceId: permission.id,
      details: {
        documentId: input.documentId,
        userId: permission.userId,
        effect: input.effect,
        isGlobalPlatformWide: isGlobal,
        reason: input.reason ?? null,
        expiresAt: input.expiresAt ?? null,
      },
      ipAddress,
    });

    return permission;
  }

  async disableDocumentForUser(
    documentId: string,
    userId: string,
    actorUserId: string | null,
    reason?: string | null,
    ipAddress: string | null = null,
  ): Promise<DocumentPermission> {
    return this.setPermission(
      {
        documentId,
        userId,
        effect: 'deny',
        isGlobalPlatformWide: false,
        reason: reason ?? 'Disabled by administrator',
      },
      actorUserId,
      ipAddress,
    );
  }

  async enableDocumentForUser(
    documentId: string,
    userId: string,
    actorUserId: string | null,
    reason?: string | null,
    expiresAt?: string | null,
    ipAddress: string | null = null,
  ): Promise<DocumentPermission> {
    return this.setPermission(
      {
        documentId,
        userId,
        effect: 'allow',
        isGlobalPlatformWide: false,
        reason: reason ?? 'Enabled by administrator',
        expiresAt: expiresAt ?? null,
      },
      actorUserId,
      ipAddress,
    );
  }

  async revokePermission(
    permissionId: string,
    actorUserId: string | null,
    ipAddress: string | null = null,
  ): Promise<void> {
    const existing = (await this.db.listDocumentPermissions()).find((p) => p.id === permissionId);
    if (!existing) {
      throw new AppError(404, 'PERMISSION_NOT_FOUND', 'Document permission not found');
    }

    await this.db.deleteDocumentPermission(permissionId);

    await this.db.createAuditLog({
      actorUserId,
      action: 'permission.revoke',
      resourceType: 'document_permission',
      resourceId: permissionId,
      details: {
        documentId: existing.documentId,
        userId: existing.userId,
        previousEffect: existing.effect,
      },
      ipAddress,
    });
  }
}
