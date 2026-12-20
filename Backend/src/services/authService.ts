import type {
  AccountStatus,
  AuthenticatedUser,
  IDatabaseAdapter,
  User,
  UserRoleName,
} from '../types/domain.js';
import {
  generateRefreshToken,
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  verifyPassword,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export interface AuthConfig {
  jwtSecret: string;
  accessTokenTtlSeconds?: number;
  refreshTokenTtlDays?: number;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthenticatedUser;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class AuthService {
  private readonly accessTokenTtlSeconds: number;
  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly db: IDatabaseAdapter,
    private readonly config: AuthConfig,
  ) {
    this.accessTokenTtlSeconds = config.accessTokenTtlSeconds ?? 900;
    this.refreshTokenTtlDays = config.refreshTokenTtlDays ?? 7;
  }

  async login(
    email: string,
    password: string,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResponse> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.db.getUserByEmail(normalizedEmail);
    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is inactive or suspended');
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await this.db.createAuditLog({
        actorUserId: user.id,
        action: 'auth.login_failed',
        resourceType: 'user',
        resourceId: user.id,
        details: { email: normalizedEmail },
        ipAddress: meta.ipAddress ?? null,
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const roles = await this.db.getUserRoles(user.id);
    const authUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles,
      status: user.status,
    };

    const refreshToken = generateRefreshToken();
    const refreshTokenHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date(
      Date.now() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    await this.db.createUserSession({
      userId: user.id,
      refreshTokenHash,
      expiresAt,
      revokedAt: null,
      replacedBySessionId: null,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ipAddress ?? null,
    });

    const accessToken = signAccessToken(
      authUser,
      this.config.jwtSecret,
      this.accessTokenTtlSeconds,
    );

    await this.db.createAuditLog({
      actorUserId: user.id,
      action: 'auth.login',
      resourceType: 'user',
      resourceId: user.id,
      details: { email: user.email },
      ipAddress: meta.ipAddress ?? null,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokenTtlSeconds,
      user: authUser,
    };
  }

  async refresh(
    refreshToken: string,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResponse> {
    const tokenHash = hashRefreshToken(refreshToken);
    const session = await this.db.getUserSessionByRefreshHash(tokenHash);
    if (!session) {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid');
    }

    // Refresh token reuse detection: if already revoked, revoke all sessions for this user
    if (session.revokedAt) {
      await this.db.revokeAllUserSessions(session.userId);
      await this.db.createAuditLog({
        actorUserId: session.userId,
        action: 'auth.refresh_reuse_detected',
        resourceType: 'user_session',
        resourceId: session.id,
        details: { userId: session.userId },
        ipAddress: meta.ipAddress ?? null,
      });
      throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Refresh token has already been used');
    }

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await this.db.revokeUserSession(session.id);
      throw new AppError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
    }

    const user = await this.db.getUserById(session.userId);
    if (!user || user.status !== 'active') {
      await this.db.revokeUserSession(session.id);
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is inactive or suspended');
    }

    const roles = await this.db.getUserRoles(user.id);
    const authUser: AuthenticatedUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles,
      status: user.status,
    };

    const nextRefreshToken = generateRefreshToken();
    const nextRefreshHash = hashRefreshToken(nextRefreshToken);
    const expiresAt = new Date(
      Date.now() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    const nextSession = await this.db.createUserSession({
      userId: user.id,
      refreshTokenHash: nextRefreshHash,
      expiresAt,
      revokedAt: null,
      replacedBySessionId: null,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ipAddress ?? null,
    });

    await this.db.revokeUserSession(session.id, nextSession.id);

    const accessToken = signAccessToken(
      authUser,
      this.config.jwtSecret,
      this.accessTokenTtlSeconds,
    );

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      expiresIn: this.accessTokenTtlSeconds,
      user: authUser,
    };
  }

  async logout(
    refreshToken?: string,
    actorUserId?: string,
    meta: RequestMeta = {},
  ): Promise<void> {
    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken);
      const session = await this.db.getUserSessionByRefreshHash(tokenHash);
      if (session && !session.revokedAt) {
        await this.db.revokeUserSession(session.id);
      }
    } else if (actorUserId) {
      await this.db.revokeAllUserSessions(actorUserId);
    }

    if (actorUserId) {
      await this.db.createAuditLog({
        actorUserId,
        action: 'auth.logout',
        resourceType: 'user',
        resourceId: actorUserId,
        details: {},
        ipAddress: meta.ipAddress ?? null,
      });
    }
  }

  async createAccount(
    input: {
      email: string;
      password: string;
      fullName: string;
      role?: UserRoleName;
      status?: AccountStatus;
      usageLimitTokens?: number | null;
    },
    actorUserId: string | null = null,
    meta: RequestMeta = {},
  ): Promise<{ user: Omit<User, 'passwordHash'>; roles: UserRoleName[] }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.db.getUserByEmail(normalizedEmail);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', `Account with email ${normalizedEmail} already exists`);
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.db.createUser({
      email: normalizedEmail,
      passwordHash,
      fullName: input.fullName.trim(),
      status: input.status ?? 'active',
      usageLimitTokens: input.usageLimitTokens ?? null,
    });

    const roleName: UserRoleName = input.role ?? 'individual_user';
    await this.db.ensureRole(roleName);
    await this.db.assignRole(user.id, roleName, actorUserId);

    const roles = await this.db.getUserRoles(user.id);

    await this.db.createAuditLog({
      actorUserId,
      action: 'account.create',
      resourceType: 'user',
      resourceId: user.id,
      details: { email: user.email, role: roleName, status: user.status },
      ipAddress: meta.ipAddress ?? null,
    });

    const { passwordHash: _ph, ...safeUser } = user;
    return { user: safeUser, roles };
  }

  async updateAccount(
    userId: string,
    patch: {
      fullName?: string;
      status?: AccountStatus;
      usageLimitTokens?: number | null;
      role?: UserRoleName;
    },
    actorUserId: string | null = null,
    meta: RequestMeta = {},
  ): Promise<{ user: Omit<User, 'passwordHash'>; roles: UserRoleName[] }> {
    const existing = await this.db.getUserById(userId);
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    }

    const updated = await this.db.updateUser(userId, {
      ...(patch.fullName !== undefined ? { fullName: patch.fullName.trim() } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.usageLimitTokens !== undefined ? { usageLimitTokens: patch.usageLimitTokens } : {}),
    });

    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    }

    if (patch.status && patch.status !== 'active') {
      await this.db.revokeAllUserSessions(userId);
    }

    if (patch.role) {
      await this.db.ensureRole(patch.role);
      await this.db.assignRole(userId, patch.role, actorUserId);
    }

    const roles = await this.db.getUserRoles(userId);

    await this.db.createAuditLog({
      actorUserId,
      action: 'account.update',
      resourceType: 'user',
      resourceId: userId,
      details: { patch },
      ipAddress: meta.ipAddress ?? null,
    });

    const { passwordHash: _ph, ...safeUser } = updated;
    return { user: safeUser, roles };
  }

  async resetPassword(
    userId: string,
    newPassword: string,
    actorUserId: string | null = null,
    meta: RequestMeta = {},
  ): Promise<void> {
    const existing = await this.db.getUserById(userId);
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found');
    }

    const passwordHash = await hashPassword(newPassword);
    await this.db.updateUser(userId, { passwordHash });
    await this.db.revokeAllUserSessions(userId);

    await this.db.createAuditLog({
      actorUserId,
      action: 'account.password_reset',
      resourceType: 'user',
      resourceId: userId,
      details: {},
      ipAddress: meta.ipAddress ?? null,
    });
  }
}
