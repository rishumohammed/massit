import { getConfig } from '../config/env.js';
import { PostgresDatabaseAdapter } from './postgresAdapter.js';

async function main(): Promise<void> {
  const cfg = getConfig();
  const adapter = new PostgresDatabaseAdapter(cfg.DATABASE_URL, cfg.PG_POOL_MAX);
  try {
    console.log('Running PostgreSQL migrations...');
    await adapter.runMigrations();
    console.log('Migrations completed successfully.');
  } finally {
    await adapter.close();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});

