const { collection } = require('../db/store');

const users = collection('users');

const normalise = (value) => String(value ?? '').trim().toLowerCase();

module.exports = {
  collection: users,
  findById: (id) => users.findById(id),
  findByEmail: (email) => (email == null ? null : users.findOne({ emailLower: normalise(email) })),
  findByRollNo: (rollNo, className) =>
    users.findOne({ rollKey: `${normalise(rollNo)}|${normalise(className)}` }),
  /**
   * Email and roll number are stored as-is for display, plus a normalised
   * lookup key that carries the unique index (see db/schema.js).
   */
  create: (doc) =>
    users.insert({
      ...doc,
      email: doc.email ? String(doc.email).trim() : null,
      emailLower: doc.email ? normalise(doc.email) : null,
      rollNo: doc.rollNo ? String(doc.rollNo).trim() : null,
      className: doc.className ? String(doc.className).trim() : null,
      rollKey: doc.rollNo ? `${normalise(doc.rollNo)}|${normalise(doc.className)}` : null,
    }),
  update: (id, patch) => users.updateById(id, patch),
  updateOne: (filter, patch) => users.updateOne(filter, patch),
  list: (filter = {}) => users.find(filter),
  count: (filter = {}) => users.count(filter),
  publicView(user) {
    if (!user) return null;
    const {
      passwordHash: _passwordHash,
      pinHash: _pinHash,
      emailLower: _emailLower,
      rollKey: _rollKey,
      ...rest
    } = user;
    // `hasPin` lets the librarian UI say "Set PIN" instead of "Reset PIN".
    return { ...rest, hasPin: Boolean(user.pinHash) };
  },
};
