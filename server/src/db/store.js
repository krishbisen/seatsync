/**
 * The single entry point to persistence.
 *
 * DATA_STORE=mongo  -> MongoDB (requires MONGO_URI)
 * DATA_STORE=json   -> server/data/*.json
 *
 * When DATA_STORE is unset we use Mongo if MONGO_URI is configured and fall back
 * to JSON otherwise, so `npm run dev` works offline and CI needs no database.
 *
 * Everything below is async. The JSON backend resolves immediately; Mongo waits
 * for the driver. Services therefore `await` model calls in both modes.
 */
const env = require('../config/env');

const implementation = env.dataStore === 'mongo' ? require('./mongoStore') : require('./jsonStore');

module.exports = {
  backend: env.dataStore,
  /** Collection names, e.g. for the seed script's wipe step. */
  collections: implementation.collections,
  collection: (name) => implementation.getCollection(name),
  /** Backwards-compatible alias kept for older imports. */
  getCollection: (name) => implementation.getCollection(name),
  connect: () => implementation.connect(),
  disconnect: () => implementation.disconnect(),
  reset: () => implementation.reset(),
  flush: () => implementation.flush(),
  withLock: (task) => implementation.withLock(task),
};
