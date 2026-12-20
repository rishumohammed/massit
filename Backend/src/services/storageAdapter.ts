import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface IObjectStorageAdapter {
  readonly driver: 'local' | 's3';
  putObject(key: string, body: Buffer, contentType?: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}

export class LocalDiskStorageAdapter implements IObjectStorageAdapter {
  public readonly driver = 'local' as const;
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
    const fullPath = path.resolve(this.baseDir, normalized);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error(`Invalid storage key path traversal attempt: ${key}`);
    }
    return fullPath;
  }

  async putObject(key: string, body: Buffer): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, body);
  }

  async getObject(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafePath(key);
    return fs.readFile(fullPath);
  }

  async deleteObject(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fs.rm(fullPath, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.resolveSafePath(key));
      return true;
    } catch {
      return false;
    }
  }

  async getSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = crypto
      .createHash('sha256')
      .update(`${key}:${exp}`)
      .digest('hex')
      .slice(0, 16);
    return `/api/v1/documents/signed?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }
}

export interface S3StorageConfig {
  endpoint: string;
  bucket: string;
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
}

/**
 * Lightweight S3-compatible object storage adapter using AWS Signature V4 over fetch.
 */
export class S3CompatibleStorageAdapter implements IObjectStorageAdapter {
  public readonly driver = 's3' as const;
  private readonly endpoint: string;
  private readonly bucket: string;
  private readonly region: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;

  constructor(config: S3StorageConfig) {
    this.endpoint = config.endpoint.replace(/\/+$/, '');
    this.bucket = config.bucket;
    this.region = config.region ?? 'us-east-1';
    this.accessKeyId = config.accessKeyId;
    this.secretAccessKey = config.secretAccessKey;
  }

  private hmac(key: Buffer | string, data: string): Buffer {
    return crypto.createHmac('sha256', key).update(data).digest();
  }

  private sha256Hex(data: Buffer | string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private buildSignedHeaders(
    method: string,
    key: string,
    payloadHash: string,
    contentType?: string,
  ): { url: string; headers: Record<string, string> } {
    const cleanKey = key.replace(/^\/+/, '');
    const urlObj = new URL(`${this.endpoint}/${this.bucket}/${cleanKey}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);

    const headers: Record<string, string> = {
      host: urlObj.host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      ...(contentType ? { 'content-type': contentType } : {}),
    };

    const signedHeaderKeys = Object.keys(headers).sort();
    const canonicalHeaders = signedHeaderKeys
      .map((k) => `${k}:${headers[k]}\n`)
      .join('');
    const signedHeaders = signedHeaderKeys.join(';');

    const canonicalRequest = [
      method,
      urlObj.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = this.hmac(`AWS4${this.secretAccessKey}`, dateStamp);
    const kRegion = this.hmac(kDate, this.region);
    const kService = this.hmac(kRegion, 's3');
    const kSigning = this.hmac(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    headers.Authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return { url: urlObj.toString(), headers };
  }

  async putObject(key: string, body: Buffer, contentType = 'application/octet-stream'): Promise<void> {
    const { url, headers } = this.buildSignedHeaders('PUT', key, this.sha256Hex(body), contentType);
    const res = await fetch(url, { method: 'PUT', headers, body });
    if (!res.ok) {
      throw new Error(`S3 putObject failed (${res.status}): ${await res.text()}`);
    }
  }

  async getObject(key: string): Promise<Buffer> {
    const { url, headers } = this.buildSignedHeaders('GET', key, this.sha256Hex(''));
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) {
      throw new Error(`S3 getObject failed (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(key: string): Promise<void> {
    const { url, headers } = this.buildSignedHeaders('DELETE', key, this.sha256Hex(''));
    const res = await fetch(url, { method: 'DELETE', headers });
    if (!res.ok && res.status !== 404) {
      throw new Error(`S3 deleteObject failed (${res.status})`);
    }
  }

  async exists(key: string): Promise<boolean> {
    const { url, headers } = this.buildSignedHeaders('HEAD', key, this.sha256Hex(''));
    const res = await fetch(url, { method: 'HEAD', headers });
    return res.ok;
  }

  async getSignedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    const cleanKey = key.replace(/^\/+/, '');
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return `${this.endpoint}/${this.bucket}/${cleanKey}?X-Amz-Expires=${exp}`;
  }
}

export function createStorageAdapter(options: {
  driver?: 'local' | 's3';
  localDir?: string;
  s3?: Partial<S3StorageConfig>;
}): IObjectStorageAdapter {
  if (
    options.driver === 's3' &&
    options.s3?.endpoint &&
    options.s3?.bucket &&
    options.s3?.accessKeyId &&
    options.s3?.secretAccessKey
  ) {
    return new S3CompatibleStorageAdapter({
      endpoint: options.s3.endpoint,
      bucket: options.s3.bucket,
      region: options.s3.region,
      accessKeyId: options.s3.accessKeyId,
      secretAccessKey: options.s3.secretAccessKey,
    });
  }
  return new LocalDiskStorageAdapter(options.localDir ?? path.resolve(process.cwd(), 'storage'));
}
