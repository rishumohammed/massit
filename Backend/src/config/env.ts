import dotenv from 'dotenv';
import { z } from 'zod';
import type { DefaultAccessPolicy } from '../types/domain.js';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  CORS_ORIGIN: z.string().default('*'),

  DB_ADAPTER: z.enum(['postgres', 'memory']).default('memory'),
  DATABASE_URL: z
    .string()
    .default('postgresql://massit:massit_dev_password@localhost:5432/massit'),
  PG_POOL_MAX: z.coerce.number().int().positive().default(20),

  REDIS_URL: z.string().default('redis://localhost:6379'),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./storage/uploads'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(50),

  AI_PROVIDER: z.enum(['auto', 'mock', 'openai', 'google', 'anthropic']).default('auto'),
  EMBEDDING_PROVIDER: z.enum(['auto', 'mock', 'openai', 'google']).default('auto'),
  OCR_PROVIDER: z.enum(['auto', 'mock', 'openai', 'google', 'anthropic']).default('auto'),

  OPENAI_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  OPENAI_CHAT_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),

  GEMINI_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_BASE_URL: z
    .string()
    .default('https://generativelanguage.googleapis.com/v1beta/openai/'),
  GEMINI_CHAT_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),

  ANTHROPIC_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  ANTHROPIC_API_KEY: z.string().optional().default(''),
  ANTHROPIC_BASE_URL: z.string().default('https://api.anthropic.com/v1'),
  ANTHROPIC_CHAT_MODEL: z.string().default('claude-3-7-sonnet-latest'),

  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),

  DEFAULT_DOCUMENT_ACCESS_POLICY: z.enum(['allow', 'deny']).default('deny'),
});

export type AppConfig = z.infer<typeof envSchema> & {
  DEFAULT_DOCUMENT_ACCESS_POLICY: DefaultAccessPolicy;
};

let cachedConfig: AppConfig | null = null;

export function getConfig(overrides?: Partial<Record<string, string>>): AppConfig {
  if (!overrides && cachedConfig) {
    return cachedConfig;
  }
  const merged = {
    ...process.env,
    ...(process.env.NODE_ENV === 'test' && !process.env.DB_ADAPTER ? { DB_ADAPTER: 'memory' } : {}),
    ...overrides,
  };
  const parsed = envSchema.parse(merged);
  if (!overrides) {
    cachedConfig = parsed;
  }
  return parsed;
}

export function resetConfigCache(): void {
  cachedConfig = null;
}

