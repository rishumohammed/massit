import type {
  AIModel,
  AIProvider,
  AIProviderType,
  ChatCompletionMessage,
  ChatCompletionResponse,
  IChatCompletionProvider,
  IDatabaseAdapter,
  IEmbeddingProvider,
  IOCRProvider,
  LanguageCode,
  OCRResult,
} from '../types/domain.js';
import { getConfig, type AppConfig } from '../config/env.js';
import {
  AnthropicOCRProvider,
  DeterministicLocalEmbeddingProvider,
  LocalMockOCRProvider,
  OpenAICompatibleEmbeddingProvider,
  OpenAICompatibleOCRProvider,
} from '../ingestion/providers.js';
import {
  AnthropicChatProvider,
  LocalDeterministicChatProvider,
  OpenAICompatibleChatProvider,
} from '../rag/generator.js';

export interface SanitizedAIProvider extends Omit<AIProvider, 'config'> {
  config: Record<string, unknown>;
  hasApiKey: boolean;
  maskedApiKey: string | null;
}

export interface ActiveProviderSummary {
  chat: { providerType: AIProviderType; providerName: string; modelName: string };
  embedding: { providerType: AIProviderType; providerName: string; modelName: string; dimensions: number };
  ocr: { providerType: AIProviderType; providerName: string; modelName: string };
}

export function maskApiKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function sanitizeProviderForResponse(provider: AIProvider): SanitizedAIProvider {
  const { apiKey, ...restConfig } = provider.config ?? {};
  const maskedApiKey = maskApiKey(apiKey);
  return {
    ...provider,
    config: restConfig,
    hasApiKey: Boolean(maskedApiKey),
    maskedApiKey,
  };
}

function getEnvKeyForProviderType(type: AIProviderType, cfg: AppConfig): string {
  if (type === 'openai') return cfg.OPENAI_API_KEY.trim();
  if (type === 'google') return cfg.GEMINI_API_KEY.trim();
  if (type === 'anthropic') return cfg.ANTHROPIC_API_KEY.trim();
  return '';
}

function getDefaultBaseUrl(type: AIProviderType, cfg: AppConfig): string {
  if (type === 'openai') return cfg.OPENAI_BASE_URL;
  if (type === 'google') return cfg.GEMINI_BASE_URL;
  if (type === 'anthropic') return cfg.ANTHROPIC_BASE_URL;
  return cfg.OPENAI_BASE_URL;
}

function getDefaultModelName(
  type: AIProviderType,
  capability: 'chat' | 'embedding' | 'ocr',
  cfg: AppConfig,
): string {
  if (capability === 'embedding') {
    return type === 'google' ? cfg.GEMINI_EMBEDDING_MODEL : cfg.OPENAI_EMBEDDING_MODEL;
  }
  if (type === 'google') return cfg.GEMINI_CHAT_MODEL;
  if (type === 'anthropic') return cfg.ANTHROPIC_CHAT_MODEL;
  return cfg.OPENAI_CHAT_MODEL;
}

function pickDbProvider(
  providers: AIProvider[],
  models: AIModel[],
  capability: 'chat' | 'embedding' | 'ocr',
  preferredType: string,
  cfg: AppConfig,
): { provider: AIProvider; apiKey: string; modelName: string; dimensions: number } | null {
  const activeProviders = providers.filter((p) => p.isActive && p.providerType !== 'mock');
  const ordered =
    preferredType !== 'auto' && preferredType !== 'mock'
      ? [
          ...activeProviders.filter((p) => p.providerType === preferredType),
          ...activeProviders.filter((p) => p.providerType !== preferredType),
        ]
      : activeProviders;

  for (const p of ordered) {
    if (capability === 'embedding' && p.providerType === 'anthropic') {
      continue; // Anthropic does not expose an embeddings endpoint
    }
    const configKey =
      typeof p.config?.apiKey === 'string' ? p.config.apiKey.trim() : '';
    const apiKey = configKey || getEnvKeyForProviderType(p.providerType, cfg);
    if (!apiKey) continue;

    const matchingModels = models.filter(
      (m) => m.providerId === p.id && m.isActive && m.capability === capability,
    );
    const chosenModel =
      matchingModels.find((m) => m.isDefault) ?? matchingModels[0];

    const rawModelName =
      chosenModel?.modelName ?? getDefaultModelName(p.providerType, capability, cfg);
    const modelName =
      p.providerType === 'google' && rawModelName === 'text-embedding-004'
        ? 'gemini-embedding-001'
        : p.providerType === 'google' && rawModelName === 'gemini-2.5-flash'
          ? 'gemini-3.5-flash-lite'
          : rawModelName;
    const dimensions = chosenModel?.dimensions ?? cfg.EMBEDDING_DIMENSIONS;

    return { provider: p, apiKey, modelName, dimensions };
  }

  return null;
}

function pickEnvProvider(
  capability: 'chat' | 'embedding' | 'ocr',
  preferredType: string,
  cfg: AppConfig,
): { type: AIProviderType; baseUrl: string; apiKey: string; modelName: string; dimensions: number } | null {
  const candidates: Array<{ type: AIProviderType; enabled: boolean; key: string }> = [
    { type: 'openai', enabled: cfg.OPENAI_ENABLED, key: cfg.OPENAI_API_KEY.trim() },
    { type: 'google', enabled: cfg.GEMINI_ENABLED, key: cfg.GEMINI_API_KEY.trim() },
    { type: 'anthropic', enabled: cfg.ANTHROPIC_ENABLED, key: cfg.ANTHROPIC_API_KEY.trim() },
  ];

  const ordered =
    preferredType !== 'auto' && preferredType !== 'mock'
      ? [
          ...candidates.filter((c) => c.type === preferredType),
          ...candidates.filter((c) => c.type !== preferredType),
        ]
      : candidates;

  for (const c of ordered) {
    if (capability === 'embedding' && c.type === 'anthropic') continue;
    if (!c.enabled || !c.key) continue;
    return {
      type: c.type,
      baseUrl: getDefaultBaseUrl(c.type, cfg),
      apiKey: c.key,
      modelName: getDefaultModelName(c.type, capability, cfg),
      dimensions: cfg.EMBEDDING_DIMENSIONS,
    };
  }

  return null;
}

export async function resolveChatProvider(db: IDatabaseAdapter): Promise<{
  provider: IChatCompletionProvider;
  meta: { providerType: AIProviderType; providerName: string; modelName: string };
}> {
  const cfg = getConfig();
  if (cfg.AI_PROVIDER === 'mock') {
    const local = new LocalDeterministicChatProvider();
    return {
      provider: local,
      meta: { providerType: 'mock', providerName: 'Local Mock RAG', modelName: local.modelName },
    };
  }

  const [providers, models] = await Promise.all([
    db.listAIProviders(),
    db.listAIModels(),
  ]);
  const dbMatch = pickDbProvider(providers, models, 'chat', cfg.AI_PROVIDER, cfg);

  if (dbMatch) {
    const baseUrl =
      dbMatch.provider.baseUrl || getDefaultBaseUrl(dbMatch.provider.providerType, cfg);
    const provider =
      dbMatch.provider.providerType === 'anthropic'
        ? new AnthropicChatProvider({ baseUrl, apiKey: dbMatch.apiKey, modelName: dbMatch.modelName })
        : new OpenAICompatibleChatProvider({ baseUrl, apiKey: dbMatch.apiKey, modelName: dbMatch.modelName });
    return {
      provider,
      meta: {
        providerType: dbMatch.provider.providerType,
        providerName: dbMatch.provider.name,
        modelName: dbMatch.modelName,
      },
    };
  }

  const envMatch = pickEnvProvider('chat', cfg.AI_PROVIDER, cfg);
  if (envMatch) {
    const provider =
      envMatch.type === 'anthropic'
        ? new AnthropicChatProvider({ baseUrl: envMatch.baseUrl, apiKey: envMatch.apiKey, modelName: envMatch.modelName })
        : new OpenAICompatibleChatProvider({ baseUrl: envMatch.baseUrl, apiKey: envMatch.apiKey, modelName: envMatch.modelName });
    return {
      provider,
      meta: {
        providerType: envMatch.type,
        providerName: `${envMatch.type} (env)`,
        modelName: envMatch.modelName,
      },
    };
  }

  const local = new LocalDeterministicChatProvider();
  return {
    provider: local,
    meta: { providerType: 'mock', providerName: 'Local Mock RAG', modelName: local.modelName },
  };
}

export async function resolveEmbeddingProvider(db: IDatabaseAdapter): Promise<{
  provider: IEmbeddingProvider;
  meta: { providerType: AIProviderType; providerName: string; modelName: string; dimensions: number };
}> {
  const cfg = getConfig();
  const local = new DeterministicLocalEmbeddingProvider();
  if (cfg.EMBEDDING_PROVIDER === 'mock') {
    return {
      provider: local,
      meta: {
        providerType: 'mock',
        providerName: 'Local Deterministic Embeddings',
        modelName: local.modelName,
        dimensions: local.dimensions,
      },
    };
  }

  const [providers, models] = await Promise.all([
    db.listAIProviders(),
    db.listAIModels(),
  ]);
  const dbMatch = pickDbProvider(providers, models, 'embedding', cfg.EMBEDDING_PROVIDER, cfg);
  if (dbMatch) {
    const baseUrl =
      dbMatch.provider.baseUrl || getDefaultBaseUrl(dbMatch.provider.providerType, cfg);
    const provider = new OpenAICompatibleEmbeddingProvider({
      baseUrl,
      apiKey: dbMatch.apiKey,
      modelName: dbMatch.modelName,
      dimensions: dbMatch.dimensions,
    });
    return {
      provider,
      meta: {
        providerType: dbMatch.provider.providerType,
        providerName: dbMatch.provider.name,
        modelName: dbMatch.modelName,
        dimensions: dbMatch.dimensions,
      },
    };
  }

  const envMatch = pickEnvProvider('embedding', cfg.EMBEDDING_PROVIDER, cfg);
  if (envMatch) {
    const provider = new OpenAICompatibleEmbeddingProvider({
      baseUrl: envMatch.baseUrl,
      apiKey: envMatch.apiKey,
      modelName: envMatch.modelName,
      dimensions: envMatch.dimensions,
    });
    return {
      provider,
      meta: {
        providerType: envMatch.type,
        providerName: `${envMatch.type} (env)`,
        modelName: envMatch.modelName,
        dimensions: envMatch.dimensions,
      },
    };
  }

  return {
    provider: local,
    meta: {
      providerType: 'mock',
      providerName: 'Local Deterministic Embeddings',
      modelName: local.modelName,
      dimensions: local.dimensions,
    },
  };
}

export async function resolveOCRProvider(db: IDatabaseAdapter): Promise<{
  provider: IOCRProvider;
  meta: { providerType: AIProviderType; providerName: string; modelName: string };
}> {
  const cfg = getConfig();
  const local = new LocalMockOCRProvider();
  if (cfg.OCR_PROVIDER === 'mock') {
    return {
      provider: local,
      meta: { providerType: 'mock', providerName: 'Local Mock OCR', modelName: local.name },
    };
  }

  const [providers, models] = await Promise.all([
    db.listAIProviders(),
    db.listAIModels(),
  ]);
  const dbMatch = pickDbProvider(providers, models, 'ocr', cfg.OCR_PROVIDER, cfg);
  if (dbMatch) {
    const baseUrl =
      dbMatch.provider.baseUrl || getDefaultBaseUrl(dbMatch.provider.providerType, cfg);
    const provider =
      dbMatch.provider.providerType === 'anthropic'
        ? new AnthropicOCRProvider({ baseUrl, apiKey: dbMatch.apiKey, modelName: dbMatch.modelName })
        : new OpenAICompatibleOCRProvider({ baseUrl, apiKey: dbMatch.apiKey, modelName: dbMatch.modelName });
    return {
      provider,
      meta: {
        providerType: dbMatch.provider.providerType,
        providerName: dbMatch.provider.name,
        modelName: dbMatch.modelName,
      },
    };
  }

  const envMatch = pickEnvProvider('ocr', cfg.OCR_PROVIDER, cfg);
  if (envMatch) {
    const provider =
      envMatch.type === 'anthropic'
        ? new AnthropicOCRProvider({ baseUrl: envMatch.baseUrl, apiKey: envMatch.apiKey, modelName: envMatch.modelName })
        : new OpenAICompatibleOCRProvider({ baseUrl: envMatch.baseUrl, apiKey: envMatch.apiKey, modelName: envMatch.modelName });
    return {
      provider,
      meta: {
        providerType: envMatch.type,
        providerName: `${envMatch.type} (env)`,
        modelName: envMatch.modelName,
      },
    };
  }

  return {
    provider: local,
    meta: { providerType: 'mock', providerName: 'Local Mock OCR', modelName: local.name },
  };
}

export async function getActiveProviderSummary(
  db: IDatabaseAdapter,
): Promise<ActiveProviderSummary> {
  const [chat, embedding, ocr] = await Promise.all([
    resolveChatProvider(db),
    resolveEmbeddingProvider(db),
    resolveOCRProvider(db),
  ]);
  return {
    chat: chat.meta,
    embedding: embedding.meta,
    ocr: ocr.meta,
  };
}

export class DynamicChatProvider implements IChatCompletionProvider {
  public readonly modelName = 'dynamic-router';
  constructor(private readonly db: IDatabaseAdapter) {}

  public async complete(
    messages: ChatCompletionMessage[],
  ): Promise<ChatCompletionResponse> {
    const { provider } = await resolveChatProvider(this.db);
    return provider.complete(messages);
  }
}

export class DynamicEmbeddingProvider implements IEmbeddingProvider {
  public readonly modelName = 'dynamic-router';
  public readonly dimensions = getConfig().EMBEDDING_DIMENSIONS;
  constructor(private readonly db: IDatabaseAdapter) {}

  public async embed(texts: string[]): Promise<number[][]> {
    const { provider } = await resolveEmbeddingProvider(this.db);
    return provider.embed(texts);
  }
}

export class DynamicOCRProvider implements IOCRProvider {
  public readonly name = 'dynamic-router';
  constructor(private readonly db: IDatabaseAdapter) {}

  public async extractTextFromBuffer(
    buffer: Buffer,
    mimeType: string,
    languageHint?: LanguageCode,
  ): Promise<OCRResult> {
    const { provider } = await resolveOCRProvider(this.db);
    return provider.extractTextFromBuffer(buffer, mimeType, languageHint);
  }
}

