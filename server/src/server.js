const store = require('./db/store');
const env = require('./config/env');
const { seedDatabase } = require('./seed/seed');
const { startAutoRelease } = require('./jobs/autoRelease');

async function bootstrap() {
  const connection = await store.connect();
  console.log(`[db] ${connection.backend} store ready (${connection.location})`);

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

  const createApp = require('./app');
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] SeatSync listening on http://localhost:${env.port}/api`);
  });

  startAutoRelease();

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received, closing connections...`);
    server.close(async () => {
      await store.flush();
      await store.disconnect();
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
