import { describe, expect, it } from 'vitest';
import { parseSseBlock } from '@/api/sse';

describe('parseSseBlock', () => {
  it('parses meta and token SSE blocks', () => {
    const meta = parseSseBlock(
      'event: meta\ndata: {"userMessageId":"u1","assistantMessageId":"a1","language":"en","insufficientEvidence":false,"modelUsed":"mock"}',
    );
    expect(meta?.event).toBe('meta');
    expect((meta?.data as { assistantMessageId: string }).assistantMessageId).toBe('a1');

    const token = parseSseBlock('event: token\ndata: {"delta":"Hello "}');
    expect(token?.event).toBe('token');
    expect((token?.data as { delta: string }).delta).toBe('Hello ');
  });

  it('returns null for empty blocks', () => {
    expect(parseSseBlock('   ')).toBeNull();
  });
});
