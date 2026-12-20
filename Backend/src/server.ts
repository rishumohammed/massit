import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { getDb } from './db/index.js';
import { seedDatabase } from './db/seed.js';

async function main(): Promise<void> {
  const cfg = getConfig();
  const db = await getDb();

  await db.ensureRole('super_admin', 'Full platform administration');
  await db.ensureRole('admin', 'Document, permission, and user administration');
  await db.ensureRole('individual_user', 'Standard individual user');

  if (db.mode === 'memory') {
    await seedDatabase(db);
  }

  const app = createApp({
    db,
    jwtSecret: cfg.JWT_ACCESS_SECRET,
    storageDir: cfg.UPLOAD_DIR,
    corsOrigin: cfg.CORS_ORIGIN,
  });

  const server = app.listen(cfg.PORT, cfg.HOST, () => {
    console.log(
      `Massit Backend listening on http://${cfg.HOST}:${cfg.PORT} (db=${db.mode}, env=${cfg.NODE_ENV})`,
    );
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
