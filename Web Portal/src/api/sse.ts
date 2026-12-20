import { API_BASE_URL, performTokenRefresh, TOKEN_STORAGE_KEYS } from './client';
import type { ChatMessage, CitationItem, LanguageCode, MessageSource } from '@/types/domain';

export interface SseMetaEvent {
  userMessageId: string;
  assistantMessageId: string;
  language: LanguageCode;
  insufficientEvidence: boolean;
  modelUsed: string | null;
}

export interface SseCitationsEvent {
  citations: CitationItem[];
  relatedInstruments?: unknown[];
}

export interface SseDoneEvent {
  assistantMessage: ChatMessage;
  sources: MessageSource[];
}

export interface StreamHandlers {
  onMeta?: (meta: SseMetaEvent) => void;
  onToken?: (delta: string) => void;
  onCitations?: (payload: SseCitationsEvent) => void;
  onDone?: (payload: SseDoneEvent) => void;
  onError?: (message: string) => void;
}

export function parseSseBlock(block: string): { event: string; data: unknown } | null {
  const lines = block.split(/\r?\n/);
  let event = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      event = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!dataLines.length) return null;
  const raw = dataLines.join('\n');
  try {
    return { event, data: JSON.parse(raw) };
  } catch {
    return { event, data: raw };
  }
}

export async function streamChatMessage(
  sessionId: string,
  payload: {
    content: string;
    language?: LanguageCode;
    asOfDate?: string;
    topK?: number;
  },
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const sendFetch = async (token: string | null) =>
    fetch(`${API_BASE_URL}/api/v1/chat/sessions/${sessionId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ ...payload, stream: true }),
      signal,
    });

  let token = localStorage.getItem(TOKEN_STORAGE_KEYS.accessToken);
  let res = await sendFetch(token);

  if (res.status === 401) {
    token = await performTokenRefresh();
    if (token) {
      res = await sendFetch(token);
    }
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Streaming request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      if (!part.trim()) continue;
      const parsed = parseSseBlock(part);
      if (!parsed) continue;

      if (parsed.event === 'meta') {
        handlers.onMeta?.(parsed.data as SseMetaEvent);
      } else if (parsed.event === 'token') {
        const d = parsed.data as { delta?: string };
        if (d.delta) handlers.onToken?.(d.delta);
      } else if (parsed.event === 'citations') {
        handlers.onCitations?.(parsed.data as SseCitationsEvent);
      } else if (parsed.event === 'done') {
        handlers.onDone?.(parsed.data as SseDoneEvent);
      } else if (parsed.event === 'error') {
        const e = parsed.data as { message?: string };
        handlers.onError?.(e.message ?? 'Streaming error');
      }
    }
  }
}
