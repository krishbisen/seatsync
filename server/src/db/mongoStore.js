/**
 * MongoDB store — the deployed half of the data layer.
 *
 * Documents use string `_id`s (24 hex chars) exactly like the JSON store, so a
 * seat or booking keeps the same identifier whichever backend is active. The
 * schemas are deliberately flexible (`strict: false`): the models own the shape,
 * the database enforces the indexes.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const { sortToMongo } = require('./filters');
const { COLLECTIONS, indexSpecs } = require('./schema');

const models = new Map();
let connectionPromise = null;
let connected = false;

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));
const newId = () => crypto.randomBytes(12).toString('hex');

function modelFor(name) {
  if (!COLLECTIONS.includes(name)) throw new Error(`Unknown collection: ${name}`);
  if (models.has(name)) return models.get(name);
  const schema = new mongoose.Schema(
    { _id: { type: String } },
    { strict: false, versionKey: false, collection: name, minimize: false }
  );

  // Indexes must live on the schema: Model.createIndexes() reads the schema,
  // not the arguments passed to it.
  for (const spec of indexSpecs(name)) {
    const { key, ...options } = spec;
    schema.index(key, options);
  }

  const model = mongoose.models[name] || mongoose.model(name, schema);
  models.set(name, model);
  return model;
}

function duplicateKeyError(err) {
  // Normalise the driver error to the shape the services already understand.
  const wrapped = new Error(err.message);
  wrapped.code = 11000;
  wrapped.keyPattern = err.keyPattern;
  wrapped.keyValue = err.keyValue;
  return wrapped;
}

async function connect() {
  if (connectionPromise) return connectionPromise;
  connectionPromise = (async () => {
    await mongoose.connect(env.mongoUri, {
      dbName: env.mongoDbName,
      serverSelectionTimeoutMS: Number(process.env.MONGO_TIMEOUT_MS || 10000),
      maxPoolSize: 10,
    });

    for (const name of COLLECTIONS) {
      const model = modelFor(name);
      try {
        // Unique indexes are the real double-booking guard, so a failure here is
        // worth a loud log line rather than a silent skip.
        await model.createIndexes();
      } catch (err) {
        console.error(`[mongo] could not build indexes for ${name}:`, err.message);
      }
    }

    connected = true;
    return { backend: 'mongo', location: `${mongoose.connection.host}/${env.mongoDbName}` };
  })();

  try {
    return await connectionPromise;
  } catch (err) {
    connectionPromise = null;
    throw err;
  }
}

async function disconnect() {
  if (!connected) return;
  await mongoose.disconnect();
  connected = false;
  connectionPromise = null;
}

/** Drop every document — used by the seed script and tests. */
async function reset() {
  for (const name of COLLECTIONS) {
    await modelFor(name).deleteMany({});
  }
}

async function flush() {
  // Mongo writes are durable when the promise resolves; nothing to drain.
}

/**
 * MongoDB already serialises writes; the only reason to keep this helper is so
 * services written against the JSON store's lock keep working unchanged.
 */
function withLock(task) {
  return Promise.resolve().then(() => task());
}

const UNIQUE_ERR = 11000;

class Collection {
  constructor(name) {
    this.name = name;
    this.model = modelFor(name);
  }

  async all() {
    return clone(await this.model.find({}).lean());
  }

  async find(filter = {}, options = {}) {
    let query = this.model.find(filter).lean();
    if (options.sort) query = query.sort(sortToMongo(options.sort));
    if (options.skip) query = query.skip(options.skip);
    if (options.limit) query = query.limit(options.limit);
    return clone(await query.exec());
  }

  async findOne(filter = {}, options = {}) {
    let query = this.model.findOne(filter).lean();
    if (options.sort) query = query.sort(sortToMongo(options.sort));
    return clone(await query.exec());
  }

  async findById(id) {
    if (id == null) return null;
    return clone(await this.model.findById(id).lean().exec());
  }

  async count(filter = {}) {
    return this.model.countDocuments(filter).exec();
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

    try {
      // ordered:true stops at the first duplicate, which is exactly the
      // behaviour the booking engine relies on.
      await this.model.insertMany(prepared, { ordered: true });
      return clone(prepared);
    } catch (err) {
      // Roll back whatever landed before the conflict so a failed batch never
      // leaves half a booking behind.
      const insertedCount = err?.result?.insertedCount ?? err?.insertedDocs?.length ?? 0;
      if (insertedCount > 0) {
        const ids = prepared.slice(0, insertedCount).map((row) => row._id);
        await this.model.deleteMany({ _id: { $in: ids } });
      }
      if (err.code === UNIQUE_ERR) throw duplicateKeyError(err);
      throw err;
    }
  }

  async updateById(id, patch) {
    if (id == null) return null;
    try {
      return clone(
        await this.model
          .findByIdAndUpdate(id, { $set: clone(patch) }, { new: true, lean: true })
          .lean()
          .exec()
      );
    } catch (err) {
      if (err.code === UNIQUE_ERR) throw duplicateKeyError(err);
      throw err;
    }
  }

  async updateOne(filter, patch) {
    try {
      const doc = await this.model
        .findOneAndUpdate(filter, { $set: clone(patch) }, { new: true, lean: true })
        .lean()
        .exec();
      return clone(doc);
    } catch (err) {
      if (err.code === UNIQUE_ERR) throw duplicateKeyError(err);
      throw err;
    }
  }

  async deleteById(id) {
    if (id == null) return false;
    const result = await this.model.deleteOne({ _id: id }).exec();
    return result.deletedCount > 0;
  }

  async deleteWhere(filter = {}) {
    const result = await this.model.deleteMany(filter).exec();
    return result.deletedCount || 0;
  }

  async replaceAll(docs) {
    await this.model.deleteMany({});
    if (!docs.length) return [];
    return this.insertMany(docs);
  }
}

function getCollection(name) {
  return new Collection(name);
}

module.exports = {
  backend: 'mongo',
  collections: COLLECTIONS,
  getCollection,
  modelFor,
  connect,
  disconnect,
  reset,
  flush,
  withLock,
};
