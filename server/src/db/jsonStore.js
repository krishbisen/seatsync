/**
 * JSON file store — the offline half of the data layer.
 *
 * It implements exactly the same interface as db/mongoStore.js (see db/store.js
 * for the contract), including Mongo-style query filters and the unique
 * constraints declared in db/schema.js. That is what lets the Jest suite run
 * without a database while the deployed API talks to MongoDB.
 *
 * Writes are applied in memory, then flushed through a serialized queue, so a
 * read-modify-write sequence can be made atomic inside withLock().
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');
const { matches, applyOptions } = require('./filters');
const { COLLECTIONS, UNIQUE, shouldCheckUnique } = require('./schema');

const state = { ready: false, data: {} };
const instances = new Map();
let writeChain = Promise.resolve();
let lockChain = Promise.resolve();

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));
const fileFor = (name) => path.join(env.dataDir, `${name}.json`);
const newId = () => crypto.randomBytes(12).toString('hex');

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
async function reset() {
  state.ready = false;
  state.data = {};
  init();
}

async function connect() {
  init();
  return { backend: 'json', location: env.dataDir };
}

async function disconnect() {
  await writeChain;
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

function duplicateKeyError(name, fields, doc) {
  const values = fields.map((field) => doc[field]).join(', ');
  const err = new Error(`Duplicate key on ${name} (${fields.join(' + ')}): ${values}`);
  err.code = 11000;
  err.keyPattern = fields.reduce((acc, field) => {
    acc[field] = 1;
    return acc;
  }, {});
  return err;
}

class Collection {
  constructor(name) {
    this.name = name;
  }

  get rows() {
    init();
    return state.data[this.name];
  }

  /** Fail when the document would violate one of the declared constraints. */
  assertUnique(doc, ignoreId) {
    for (const fields of UNIQUE[this.name] || []) {
      if (!shouldCheckUnique(doc, fields)) continue;
      const clash = this.rows.find(
        (row) => row._id !== ignoreId && fields.every((field) => row[field] === doc[field])
      );
      if (clash) throw duplicateKeyError(this.name, fields, doc);
    }
  }

  async all() {
    return clone(this.rows);
  }

  async find(filter = {}, options = {}) {
    const rows = this.rows.filter((row) => matches(row, filter));
    return clone(applyOptions(rows, options));
  }

  async findOne(filter = {}, options = {}) {
    const rows = this.rows.filter((row) => matches(row, filter));
    const [first] = applyOptions(rows, { ...options, limit: 1 });
    return clone(first || null);
  }

  async findById(id) {
    if (id == null) return null;
    return clone(this.rows.find((row) => row._id === id) || null);
  }

  async count(filter = {}) {
    return this.rows.filter((row) => matches(row, filter)).length;
  }

  async insert(doc) {
    const [row] = await this.insertMany([doc]);
    return row;
  }

  async insertMany(docs) {
    const now = new Date().toISOString();
    const prepared = docs.map((doc) => ({
      _id: doc._id || newId(),
      ...clone(doc),
      createdAt: doc.createdAt || now,
      updatedAt: doc.updatedAt || now,
    }));

    // Insert one at a time so a constraint failure leaves nothing half-written.
    const inserted = [];
    try {
      for (const row of prepared) {
        this.assertUnique(row);
        this.rows.push(row);
        inserted.push(row);
      }
    } catch (err) {
      for (const row of inserted) {
        const index = this.rows.indexOf(row);
        if (index !== -1) this.rows.splice(index, 1);
      }
      throw err;
    }

    if (inserted.length) flushCollection(this.name);
    return clone(inserted);
  }

  async updateById(id, patch) {
    const rows = this.rows;
    const index = rows.findIndex((row) => row._id === id);
    if (index === -1) return null;
    const next = { ...rows[index], ...clone(patch), updatedAt: new Date().toISOString() };
    this.assertUnique(next, id);
    rows[index] = next;
    flushCollection(this.name);
    return clone(next);
  }

  async updateOne(filter, patch) {
    const row = this.rows.find((candidate) => matches(candidate, filter));
    if (!row) return null;
    return this.updateById(row._id, patch);
  }

  async deleteById(id) {
    const rows = this.rows;
    const index = rows.findIndex((row) => row._id === id);
    if (index === -1) return false;
    rows.splice(index, 1);
    flushCollection(this.name);
    return true;
  }

  async deleteWhere(filter = {}) {
    const rows = this.rows;
    let removed = 0;
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (matches(rows[i], filter)) {
        rows.splice(i, 1);
        removed += 1;
      }
    }
    if (removed) flushCollection(this.name);
    return removed;
  }

  async replaceAll(docs) {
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
  backend: 'json',
  collections: COLLECTIONS,
  getCollection,
  connect,
  disconnect,
  init,
  reset,
  flush,
  withLock,
  dataDir: env.dataDir,
};
