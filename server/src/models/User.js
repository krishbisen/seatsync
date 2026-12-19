const { getCollection } = require('../db/jsonStore');

const users = getCollection('users');

module.exports = {
  collection: users,
  findById: (id) => users.findById(id),
  findByEmail: (email) =>
    users.findOne((u) => String(u.email || '').toLowerCase() === String(email || '').toLowerCase()),
  findByRollNo: (rollNo, className) =>
    users.findOne(
      (u) =>
        String(u.rollNo || '').toLowerCase() === String(rollNo || '').toLowerCase() &&
        String(u.className || '').toLowerCase() === String(className || '').toLowerCase()
    ),
  create: (doc) => users.insert(doc),
  update: (id, patch) => users.updateById(id, patch),
  list: () => users.find(),
  publicView(user) {
    if (!user) return null;
    const { passwordHash: _passwordHash, ...rest } = user;
    return rest;
  },
};
