import { getConfig } from '../config/env.js';
import type { IDatabaseAdapter } from '../types/domain.js';
import { MemoryDatabaseAdapter } from './memoryAdapter.js';
import { PostgresDatabaseAdapter } from './postgresAdapter.js';

export { MemoryDatabaseAdapter } from './memoryAdapter.js';
export { PostgresDatabaseAdapter } from './postgresAdapter.js';

let defaultAdapter: IDatabaseAdapter | null = null;

export function createDatabaseAdapter(mode?: 'postgres' | 'memory'): IDatabaseAdapter {
  const cfg = getConfig();
  const targetMode = mode ?? cfg.DB_ADAPTER;
  if (targetMode === 'postgres') {
    return new PostgresDatabaseAdapter(cfg.DATABASE_URL, cfg.PG_POOL_MAX);
  }
  return new MemoryDatabaseAdapter();
}

export async function getDb(): Promise<IDatabaseAdapter> {
  if (!defaultAdapter) {
    defaultAdapter = createDatabaseAdapter();
    await defaultAdapter.init();
  }
  return defaultAdapter;
}

export function setDb(adapter: IDatabaseAdapter | null): void {
  defaultAdapter = adapter;
}

