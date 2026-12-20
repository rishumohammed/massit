import type { IDatabaseAdapter, UserRoleName } from '../types/domain.js';
import { getConfig } from '../config/env.js';
import { hashPassword } from '../middleware/auth.js';
import { getDb } from './index.js';

export const DEFAULT_CATEGORIES = [
  { name: 'Building Rules', slug: 'building-rules', description: 'State and municipal building rules (e.g. KPBR)' },
  { name: 'NHAI Regulations', slug: 'nhai-regulations', description: 'National Highways Authority of India guidelines' },
  { name: 'Government Orders', slug: 'government-orders', description: 'Official government orders and notifications' },
  { name: 'Special Orders', slug: 'special-orders', description: 'Targeted special orders and exemptions' },
  { name: 'Land Documentation', slug: 'land-documentation', description: 'Land use, zoning, and revenue rules' },
  { name: 'Loan Documentation', slug: 'loan-documentation', description: 'Housing and infrastructure loan documentation' },
  { name: 'Circulars and Clarifications', slug: 'circulars-and-clarifications', description: 'Administrative circulars and clarifications' },
  { name: 'Other Documents', slug: 'other-documents', description: 'Miscellaneous regulatory and reference documents' },
];

export async function seedDatabase(db: IDatabaseAdapter): Promise<{
  usersCreated: string[];
  categoriesCreated: string[];
}> {
  await db.ensureRole('super_admin', 'Full platform administration');
  await db.ensureRole('admin', 'Document, permission, and user administration');
  await db.ensureRole('individual_user', 'Standard individual user');

  const demoUsers: Array<{
    email: string;
    password: string;
    fullName: string;
    role: UserRoleName;
  }> = [
    {
      email: 'superadmin@massit.local',
      password: 'SuperAdmin123!',
      fullName: 'Platform Super Admin',
      role: 'super_admin',
    },
    {
      email: 'admin@massit.local',
      password: 'Admin123!',
      fullName: 'Regulatory Admin',
      role: 'admin',
    },
    {
      email: 'user@massit.local',
      password: 'User123!',
      fullName: 'Individual User',
      role: 'individual_user',
    },
  ];

  const usersCreated: string[] = [];
  for (const u of demoUsers) {
    const existing = await db.getUserByEmail(u.email);
    if (!existing) {
      const passwordHash = await hashPassword(u.password);
      const created = await db.createUser({
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        status: 'active',
        usageLimitTokens: null,
      });
      await db.assignRole(created.id, u.role, null);
      usersCreated.push(u.email);
    }
  }

  const existingCategories = await db.listDocumentCategories();
  const existingSlugs = new Set(existingCategories.map((c) => c.slug));
  const categoriesCreated: string[] = [];

  for (const cat of DEFAULT_CATEGORIES) {
    if (!existingSlugs.has(cat.slug)) {
      await db.createDocumentCategory(cat);
      categoriesCreated.push(cat.slug);
    }
  }

  const defaultPolicy = await db.getSystemSetting('default_document_access_policy');
  if (!defaultPolicy) {
    await db.setSystemSetting(
      'default_document_access_policy',
      'deny',
      'Default access policy for newly uploaded documents',
      null,
    );
  }

  // Seed default AI providers (OpenAI, Google Gemini, Anthropic Claude) idempotently
  const cfg = getConfig();
  const existingProviders = await db.listAIProviders();
  const existingByType = new Set(existingProviders.map((p) => p.providerType));
  const defaultProviders: Array<{
    name: string;
    providerType: 'openai' | 'google' | 'anthropic';
    baseUrl: string;
    isActive: boolean;
    config: Record<string, unknown>;
    models: Array<{ modelName: string; capability: 'chat' | 'embedding' | 'ocr'; dimensions: number | null; isDefault: boolean }>;
  }> = [
    {
      name: 'OpenAI',
      providerType: 'openai',
      baseUrl: cfg.OPENAI_BASE_URL,
      isActive: cfg.OPENAI_ENABLED && Boolean(cfg.OPENAI_API_KEY.trim()),
      config: cfg.OPENAI_API_KEY.trim() ? { apiKey: cfg.OPENAI_API_KEY.trim() } : {},
      models: [
        { modelName: cfg.OPENAI_CHAT_MODEL, capability: 'chat', dimensions: null, isDefault: true },
        { modelName: cfg.OPENAI_EMBEDDING_MODEL, capability: 'embedding', dimensions: cfg.EMBEDDING_DIMENSIONS, isDefault: true },
      ],
    },
    {
      name: 'Google Gemini',
      providerType: 'google',
      baseUrl: cfg.GEMINI_BASE_URL,
      isActive: cfg.GEMINI_ENABLED && Boolean(cfg.GEMINI_API_KEY.trim()),
      config: cfg.GEMINI_API_KEY.trim() ? { apiKey: cfg.GEMINI_API_KEY.trim() } : {},
      models: [
        { modelName: cfg.GEMINI_CHAT_MODEL, capability: 'chat', dimensions: null, isDefault: true },
        { modelName: cfg.GEMINI_EMBEDDING_MODEL, capability: 'embedding', dimensions: 768, isDefault: true },
      ],
    },
    {
      name: 'Anthropic Claude',
      providerType: 'anthropic',
      baseUrl: cfg.ANTHROPIC_BASE_URL,
      isActive: cfg.ANTHROPIC_ENABLED && Boolean(cfg.ANTHROPIC_API_KEY.trim()),
      config: cfg.ANTHROPIC_API_KEY.trim() ? { apiKey: cfg.ANTHROPIC_API_KEY.trim() } : {},
      models: [
        { modelName: cfg.ANTHROPIC_CHAT_MODEL, capability: 'chat', dimensions: null, isDefault: true },
      ],
    },
  ];

  for (const spec of defaultProviders) {
    if (!existingByType.has(spec.providerType)) {
      const created = await db.upsertAIProvider({
        name: spec.name,
        providerType: spec.providerType,
        baseUrl: spec.baseUrl,
        isActive: spec.isActive,
        config: spec.config,
      });
      for (const m of spec.models) {
        await db.upsertAIModel({
          providerId: created.id,
          modelName: m.modelName,
          capability: m.capability,
          dimensions: m.dimensions,
          isDefault: m.isDefault,
          isActive: true,
        });
      }
    }
  }

  return { usersCreated, categoriesCreated };
}

// Run as CLI script when invoked directly
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  getDb()
    .then(async (db) => {
      const result = await seedDatabase(db);
      console.log('Seed completed:', result);
      await db.close();
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
