import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { MemoryDatabaseAdapter } from '../src/db/memoryAdapter.js';
import { seedDatabase } from '../src/db/seed.js';
import { AnthropicChatProvider } from '../src/rag/generator.js';

describe('Multi-Provider AI Settings & Dynamic Enable/Disable', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('seeds OpenAI, Google Gemini, and Anthropic Claude, masks keys, and switches dynamically on enable/disable', async () => {
    const db = new MemoryDatabaseAdapter();
    await seedDatabase(db);
    const app = createApp({ db, disableRateLimit: true });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'superadmin@massit.local', password: 'SuperAdmin123!' });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;

    // 1. Seeded providers should exist and default to mock when no keys are configured
    const initialRes = await request(app)
      .get('/api/v1/admin/ai-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(initialRes.status).toBe(200);
    const types = (initialRes.body.providers as Array<{ providerType: string }>).map(
      (p) => p.providerType,
    );
    expect(types).toEqual(expect.arrayContaining(['openai', 'google', 'anthropic']));
    expect(initialRes.body.activeSummary.chat.providerType).toBe('mock');

    const gemini = initialRes.body.providers.find(
      (p: { providerType: string }) => p.providerType === 'google',
    );
    const claude = initialRes.body.providers.find(
      (p: { providerType: string }) => p.providerType === 'anthropic',
    );

    // 2. Configure and enable Gemini API key -> masks key in response & activates Gemini
    const setGeminiRes = await request(app)
      .post('/api/v1/admin/ai-settings/providers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        id: gemini.id,
        name: gemini.name,
        providerType: 'google',
        baseUrl: gemini.baseUrl,
        isActive: true,
        config: { apiKey: 'AIzaSyTestGeminiKey123456' },
      });
    expect(setGeminiRes.status).toBe(201);
    expect(setGeminiRes.body.provider.hasApiKey).toBe(true);
    expect(setGeminiRes.body.provider.maskedApiKey).toBe('AIza••••3456');
    expect(setGeminiRes.body.provider.config.apiKey).toBeUndefined();

    const afterGeminiRes = await request(app)
      .get('/api/v1/admin/ai-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(afterGeminiRes.body.activeSummary.chat.providerType).toBe('google');
    expect(afterGeminiRes.body.activeSummary.embedding.providerType).toBe('google');

    // 3. Configure & enable Claude, then disable Gemini (without re-sending Gemini's key)
    await request(app)
      .post('/api/v1/admin/ai-settings/providers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        id: claude.id,
        name: claude.name,
        providerType: 'anthropic',
        baseUrl: claude.baseUrl,
        isActive: true,
        config: { apiKey: 'sk-ant-test-key-9999' },
      });

    await request(app)
      .post('/api/v1/admin/ai-settings/providers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        id: gemini.id,
        name: gemini.name,
        providerType: 'google',
        baseUrl: gemini.baseUrl,
        isActive: false,
      });

    const afterDisableGeminiRes = await request(app)
      .get('/api/v1/admin/ai-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(afterDisableGeminiRes.body.activeSummary.chat.providerType).toBe('anthropic');
    // Gemini's key must still be preserved even though it was disabled
    const geminiAfterDisable = afterDisableGeminiRes.body.providers.find(
      (p: { providerType: string }) => p.providerType === 'google',
    );
    expect(geminiAfterDisable.isActive).toBe(false);
    expect(geminiAfterDisable.hasApiKey).toBe(true);
    // Embedding falls back to mock since Anthropic has no embeddings API and Gemini is disabled
    expect(afterDisableGeminiRes.body.activeSummary.embedding.providerType).toBe('mock');
  });

  it('formats Anthropic Messages API requests and parses text blocks', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Minimum setback is 3.0m [Rule 23(1)].' }],
          usage: { input_tokens: 42, output_tokens: 12 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const provider = new AnthropicChatProvider({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant-test-1234',
      modelName: 'claude-3-7-sonnet-latest',
    });

    const res = await provider.complete([
      { role: 'system', content: 'Be grounded.' },
      { role: 'user', content: 'What is the setback?' },
    ]);

    expect(res.content).toBe('Minimum setback is 3.0m [Rule 23(1)].');
    expect(res.promptTokens).toBe(42);
    expect(res.completionTokens).toBe(12);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect((init?.headers as Record<string, string>)['x-api-key']).toBe('sk-ant-test-1234');
  });
});
