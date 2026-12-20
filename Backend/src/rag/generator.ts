import type {
  ChatCompletionMessage,
  ChatCompletionResponse,
  IChatCompletionProvider,
} from '../types/domain.js';
import type { OpenAICompatibleConfig } from '../ingestion/providers.js';
import { detectLanguage, estimateTokenCount } from '../ingestion/language.js';

interface ParsedSourceBlock {
  index: string;
  title: string;
  version: string;
  section: string;
  page: string;
  instrumentType: string;
  effectiveFrom: string;
  effectiveTo: string;
  content: string;
}

function parseSourceBlocks(text: string): ParsedSourceBlock[] {
  const blocks: ParsedSourceBlock[] = [];
  const regex = /<source_document\s+([^>]+)>([\s\S]*?)<\/source_document>/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const attrsRaw = match[1];
    const content = match[2].trim();
    const getAttr = (name: string): string => {
      const m = attrsRaw.match(new RegExp(`${name}="([^"]*)"`));
      return m ? m[1] : '';
    };
    blocks.push({
      index: getAttr('index') || String(blocks.length + 1),
      title: getAttr('title') || 'Document',
      version: getAttr('version') || '1.0',
      section: getAttr('section') || 'N/A',
      page: getAttr('page') || '1',
      instrumentType: getAttr('instrument_type'),
      effectiveFrom: getAttr('effective_from'),
      effectiveTo: getAttr('effective_to'),
      content,
    });
  }
  return blocks;
}

/**
 * Deterministic offline chat provider that synthesizes a grounded, cited answer
 * strictly from the retrieved <source_document> blocks without inventing facts.
 */
export class LocalDeterministicChatProvider implements IChatCompletionProvider {
  public readonly modelName = 'local-deterministic-rag';

  public async complete(
    messages: ChatCompletionMessage[]
  ): Promise<ChatCompletionResponse> {
    const fullPrompt = messages.map((m) => m.content).join('\n');
    const sources = parseSourceBlocks(fullPrompt);
    const lastUserMsg =
      [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
    const lang = detectLanguage(lastUserMsg);

    if (sources.length === 0) {
      const noAns =
        lang === 'ml'
          ? 'ലഭ്യമായ രേഖകളിൽ ഈ ചോദ്യത്തിന് മതിയായ തെളിവുകൾ കണ്ടെത്താനായില്ല.'
          : 'Insufficient evidence in the authorized documents to answer this question.';
      return {
        content: noAns,
        modelUsed: this.modelName,
        promptTokens: estimateTokenCount(fullPrompt),
        completionTokens: estimateTokenCount(noAns),
      };
    }

    const lines: string[] = [];
    if (lang === 'ml') {
      lines.push('അംഗീകൃത രേഖകളിൽ നിന്നുള്ള വിവരങ്ങൾ അടിസ്ഥാനമാക്കി:');
    } else {
      lines.push('Based on the authorized regulatory documents:');
    }

    const topSources = sources.slice(0, 4);
    for (const src of topSources) {
      const excerpt =
        src.content.length > 420
          ? `${src.content.slice(0, 417).trim()}...`
          : src.content;
      const dateNote =
        src.effectiveFrom || src.effectiveTo
          ? ` (Effective: ${src.effectiveFrom || 'N/A'} to ${src.effectiveTo || 'present'})`
          : '';
      const typeNote = src.instrumentType ? ` [${src.instrumentType}]` : '';
      lines.push(
        `- [${src.title}, v${src.version}, ${src.section}, Page ${src.page}]${typeNote}${dateNote}: ${excerpt}`
      );
    }

    const content = lines.join('\n\n');
    return {
      content,
      modelUsed: this.modelName,
      promptTokens: estimateTokenCount(fullPrompt),
      completionTokens: estimateTokenCount(content),
    };
  }
}

/**
 * OpenAI-compatible chat completion provider for production LLM synthesis.
 */
export class OpenAICompatibleChatProvider implements IChatCompletionProvider {
  public readonly modelName: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.modelName = config.modelName;
  }

  public async complete(
    messages: ChatCompletionMessage[]
  ): Promise<ChatCompletionResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        messages,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Chat API error (${response.status}): ${errText}`);
    }

    const payload = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const content = payload.choices[0]?.message?.content?.trim() ?? '';
    return {
      content,
      modelUsed: this.modelName,
      promptTokens: payload.usage?.prompt_tokens ?? 0,
      completionTokens: payload.usage?.completion_tokens ?? 0,
    };
  }
}

/**
 * Anthropic Claude chat completion provider using the Messages API (/v1/messages).
 */
export class AnthropicChatProvider implements IChatCompletionProvider {
  public readonly modelName: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: OpenAICompatibleConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.apiKey = config.apiKey;
    this.modelName = config.modelName;
  }

  public async complete(
    messages: ChatCompletionMessage[]
  ): Promise<ChatCompletionResponse> {
    const systemParts = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content.trim())
      .filter(Boolean);
    const nonSystem = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }));

    const response = await fetch(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.modelName,
        max_tokens: 2048,
        temperature: 0.1,
        ...(systemParts.length > 0 ? { system: systemParts.join('\n\n') } : {}),
        messages: nonSystem.length > 0 ? nonSystem : [{ role: 'user', content: '' }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic API error (${response.status}): ${errText}`);
    }

    const payload = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };

    const content =
      payload.content
        ?.filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text!)
        .join('\n')
        .trim() ?? '';

    return {
      content,
      modelUsed: this.modelName,
      promptTokens: payload.usage?.input_tokens ?? 0,
      completionTokens: payload.usage?.output_tokens ?? 0,
    };
  }
}
