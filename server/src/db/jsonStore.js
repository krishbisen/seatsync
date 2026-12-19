/**
 * JSON file store.
 *
 * This module is the only place that touches persistence. It exposes the same
 * shape a Mongoose model would (find / findOne / findById / insert / update /
 * remove), so swapping this adapter for MongoDB later is a single-module change:
 * every model in src/models is written against these helpers, never against fs.
 *
 * Writes are kept in memory and flushed to disk through a serialized queue, so a
 * read-modify-write sequence can be made atomic inside withLock().
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');

const COLLECTIONS = [
  'users',
  'libraries',
  'floors',
  'zones',
  'seats',
  'rooms',
  'bookings',
  'bookingSlots',
  'accessRequests',
  'auditLogs',
  'announcements',
];

const state = { ready: false, data: {} };
const instances = new Map();
let writeChain = Promise.resolve();
let lockChain = Promise.resolve();

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));
const fileFor = (name) => path.join(env.dataDir, `${name}.json`);

function sleepSync(ms) {
  // Sync backoff without burning CPU the way a busy loop does.
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function writeAtomic(target, contents) {
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, contents);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      fs.renameSync(tmp, target);
      return;
    } catch (err) {
      const retryable = ['EPERM', 'EBUSY', 'EACCES'].includes(err.code);
      if (!retryable) throw err;
      if (attempt === 5) {
        // Windows antivirus/indexers can keep a handle open; fall back to a
        // direct overwrite so a single rename never takes the process down.
        fs.writeFileSync(target, contents);
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* ignore */
        }
        return;
      }
      sleepSync(25 * (attempt + 1));
    }
  }
}

function flushCollection(name) {
  // A failed write must never poison the queue for every later write.
  writeChain = writeChain.then(() => {
    try {
      writeAtomic(fileFor(name), `${JSON.stringify(state.data[name], null, 2)}\n`);
    } catch (err) {
      console.error(`[jsonStore] failed to persist ${name}:`, err.message);
    }
  });
  return writeChain;
}

function init() {
  if (state.ready) return state;
  fs.mkdirSync(env.dataDir, { recursive: true });
  for (const name of COLLECTIONS) {
    const file = fileFor(name);
    let rows = [];
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      try {
        rows = raw.trim() ? JSON.parse(raw) : [];
      } catch (err) {
        const backup = `${file}.corrupt-${Date.now()}`;
        fs.copyFileSync(file, backup);
        const message =
          `[jsonStore] ${name}.json is not valid JSON. Original kept at ${backup}. ` +
          'Refusing to overwrite it silently.';
        if (env.isProduction) throw new Error(message);
        console.warn(message);
        rows = [];
      }
    } else {
      fs.writeFileSync(file, '[]\n');
    }
    state.data[name] = Array.isArray(rows) ? rows : [];
  }
  state.ready = true;
  return state;
}

/** Drop the in-memory cache. Used by tests after swapping DATA_DIR. */
function reset() {
  state.ready = false;
  state.data = {};
  return init();
}

/** Resolve once every pending disk write has completed. */
function flush() {
  init();
  return writeChain;
}

/** Serialize a read-modify-write critical section (used by the booking engine). */
function withLock(task) {
  const run = lockChain.then(() => task());
  lockChain = run.catch(() => {});
  return run;
}

class Collection {
  constructor(name) {
    this.name = name;
    this.indexes = [];
  }

  get rows() {
    init();
    return state.data[this.name];
  }

  all() {
    return clone(this.rows);
  }

  find(predicate = () => true) {
    return clone(this.rows.filter(predicate));
  }

  findOne(predicate) {
    const row = this.rows.find(predicate);
    return clone(row || null);
  }

  findById(id) {
    return this.findOne((row) => row._id === id);
  }

  count(predicate) {
    return predicate ? this.rows.filter(predicate).length : this.rows.length;
  }

  insert(doc) {
    const now = new Date().toISOString();
    const row = {
      _id: doc._id || crypto.randomBytes(12).toString('hex'),
      ...clone(doc),
      createdAt: doc.createdAt || now,
      updatedAt: now,
    };
    this.rows.push(row);
    flushCollection(this.name);
    return clone(row);
  }

  insertMany(docs) {
    const inserted = docs.map((doc) => {
      const now = new Date().toISOString();
      const row = {
        _id: doc._id || crypto.randomBytes(12).toString('hex'),
        ...clone(doc),
        createdAt: doc.createdAt || now,
        updatedAt: now,
      };
      this.rows.push(row);
      return row;
    });
    flushCollection(this.name);
    return clone(inserted);
  }

  updateById(id, patch) {
    const rows = this.rows;
    const index = rows.findIndex((row) => row._id === id);
    if (index === -1) return null;
    rows[index] = { ...rows[index], ...clone(patch), updatedAt: new Date().toISOString() };
    flushCollection(this.name);
    return clone(rows[index]);
  }

  deleteById(id) {
    const rows = this.rows;
    const index = rows.findIndex((row) => row._id === id);
    if (index === -1) return false;
    rows.splice(index, 1);
    flushCollection(this.name);
    return true;
  }

  deleteWhere(predicate) {
    const rows = this.rows;
    let removed = 0;
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (predicate(rows[i])) {
        rows.splice(i, 1);
        removed += 1;
      }
    }
    if (removed) flushCollection(this.name);
    return removed;
  }

  replaceAll(docs) {
    state.data[this.name] = clone(docs);
    flushCollection(this.name);
    return this.all();
  }
}

function getCollection(name) {
  if (!COLLECTIONS.includes(name)) throw new Error(`Unknown collection: ${name}`);
  if (!instances.has(name)) instances.set(name, new Collection(name));
  return instances.get(name);
}

module.exports = {
  COLLECTIONS,
  getCollection,
  init,
  reset,
  flush,
  withLock,
  dataDir: env.dataDir,
};
