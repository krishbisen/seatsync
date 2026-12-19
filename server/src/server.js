const createApp = require('./app');
const env = require('./config/env');
const store = require('./db/jsonStore');
const { seedDatabase } = require('./seed/seed');
const { startAutoRelease } = require('./jobs/autoRelease');

async function bootstrap() {
  store.init();

  if (env.allowDemoSeed) {
    const seed = await seedDatabase();
    if (seed.seeded) {
      console.log(
        `[seed] created demo library with ${seed.seats} seats and ${seed.users.length} accounts`
      );
      if (env.isProduction) console.warn('[seed] demo accounts exist because SEED_DEMO=true');
    }
  } else {
    console.log('[seed] skipped: demo seeding is disabled outside development');
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] SeatSync listening on http://localhost:${env.port}/api`);
    console.log(`[api] data store: ${store.dataDir}`);
  });

  startAutoRelease();

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, flushing data store...`);
    server.close(async () => {
      await store.flush();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return server;
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('[api] failed to start', err);
    process.exit(1);
  });
}

module.exports = bootstrap;
