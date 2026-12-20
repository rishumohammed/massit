import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedUser, IDatabaseAdapter, UserRoleName } from '../types/domain.js';
import { AppError } from './errorHandler.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: UserRoleName[];
  type: 'access';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

const BCRYPT_ROUNDS = 10;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString('hex');
}

export function signAccessToken(
  user: Pick<AuthenticatedUser, 'id' | 'email' | 'roles'>,
  jwtSecret: string,
  expiresInSeconds = 900,
): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    roles: user.roles,
    type: 'access',
  };
  return jwt.sign(payload, jwtSecret, { expiresIn: expiresInSeconds });
}

export function verifyAccessToken(token: string, jwtSecret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, jwtSecret) as AccessTokenPayload;
  if (!decoded || decoded.type !== 'access' || !decoded.sub) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
  }
  return decoded;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  // Support query token for EventSource/SSE clients that cannot set Authorization headers
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  return null;
}

export function createAuthenticateMiddleware(db: IDatabaseAdapter, jwtSecret: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractBearerToken(req);
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
      }

      let payload: AccessTokenPayload;
      try {
        payload = verifyAccessToken(token, jwtSecret);
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
      }

      const user = await db.getUserById(payload.sub);
      if (!user) {
        throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
      }
      if (user.status !== 'active') {
        throw new AppError(403, 'ACCOUNT_INACTIVE', 'Account is inactive or suspended');
      }

      const roles = await db.getUserRoles(user.id);
      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        roles,
        status: user.status,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRoles(...allowedRoles: UserRoleName[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    const hasRole = req.user.roles.some((r) => allowedRoles.includes(r));
    if (!hasRole) {
      next(new AppError(403, 'FORBIDDEN', 'Insufficient role permissions'));
      return;
    }
    next();
  };
}
