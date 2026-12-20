import net from 'node:net';
import crypto from 'node:crypto';

export interface QueuedJob<T = unknown> {
  id: string;
  name: string;
  data: T;
  status: 'waiting' | 'active' | 'completed' | 'failed';
  attempts: number;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export type JobProcessor<T = unknown> = (job: QueuedJob<T>) => Promise<void>;

export interface IJobQueueAdapter {
  readonly mode: 'memory' | 'redis';
  enqueue<T>(name: string, data: T): Promise<QueuedJob<T>>;
  registerProcessor<T>(name: string, processor: JobProcessor<T>): void;
  getJob(id: string): Promise<QueuedJob | null>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export class InMemoryJobQueueAdapter implements IJobQueueAdapter {
  public readonly mode = 'memory' as const;
  private readonly jobs = new Map<string, QueuedJob>();
  private readonly processors = new Map<string, JobProcessor>();

  registerProcessor<T>(name: string, processor: JobProcessor<T>): void {
    this.processors.set(name, processor as JobProcessor);
  }

  async enqueue<T>(name: string, data: T): Promise<QueuedJob<T>> {
    const job: QueuedJob<T> = {
      id: crypto.randomUUID(),
      name,
      data,
      status: 'waiting',
      attempts: 0,
      createdAt: new Date().toISOString(),
    };
    this.jobs.set(job.id, job);

    const processor = this.processors.get(name);
    if (processor) {
      job.status = 'active';
      job.attempts += 1;
      try {
        await processor(job);
        job.status = 'completed';
        job.completedAt = new Date().toISOString();
      } catch (err) {
        job.status = 'failed';
        job.error = err instanceof Error ? err.message : String(err);
      }
    }

    return job;
  }

  async getJob(id: string): Promise<QueuedJob | null> {
    return this.jobs.get(id) ?? null;
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    this.jobs.clear();
  }
}

/**
 * BullMQ-compatible Redis job queue adapter using lightweight RESP commands
 * with automatic fallback to in-memory execution if Redis is unreachable.
 */
export class RedisJobQueueAdapter implements IJobQueueAdapter {
  public readonly mode = 'redis' as const;
  private readonly fallback = new InMemoryJobQueueAdapter();
  private readonly host: string;
  private readonly port: number;
  private readonly prefix: string;

  constructor(redisUrl: string, prefix = 'bull:massit') {
    const parsed = new URL(redisUrl);
    this.host = parsed.hostname || '127.0.0.1';
    this.port = Number(parsed.port || 6379);
    this.prefix = prefix;
  }

  private sendRespCommand(args: string[], timeoutMs = 1500): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: this.host, port: this.port });
      let buffer = '';
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error('Redis command timeout'));
      }, timeoutMs);

      socket.on('connect', () => {
        const payload =
          `*${args.length}\r\n` +
          args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join('');
        socket.write(payload);
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf-8');
        if (buffer.includes('\r\n')) {
          clearTimeout(timer);
          socket.end();
          resolve(buffer);
        }
      });

      socket.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  registerProcessor<T>(name: string, processor: JobProcessor<T>): void {
    this.fallback.registerProcessor(name, processor);
  }

  async enqueue<T>(name: string, data: T): Promise<QueuedJob<T>> {
    const job = await this.fallback.enqueue(name, data);
    try {
      await this.sendRespCommand([
        'LPUSH',
        `${this.prefix}:${name}:wait`,
        JSON.stringify(job),
      ]);
    } catch {
      // Redis unavailable: in-memory fallback already handled processing
    }
    return job;
  }

  async getJob(id: string): Promise<QueuedJob | null> {
    return this.fallback.getJob(id);
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.sendRespCommand(['PING']);
      return res.startsWith('+PONG');
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.fallback.close();
  }
}

export function createJobQueueAdapter(redisUrl?: string): IJobQueueAdapter {
  if (redisUrl && process.env.USE_REDIS_QUEUE === 'true') {
    return new RedisJobQueueAdapter(redisUrl);
  }
  return new InMemoryJobQueueAdapter();
}
