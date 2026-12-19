const { collection } = require('../db/store');

const announcements = collection('announcements');

// Pinned first, then newest — identical ordering in both storage backends.
const ORDER = [{ pinned: -1 }, { createdAt: -1 }];

module.exports = {
  collection: announcements,
  findById: (id) => announcements.findById(id),
  list: () => announcements.find({}, { sort: ORDER }),
  active: (now = new Date()) =>
    announcements.find(
      { $or: [{ expiresAt: null }, { expiresAt: { $gt: now.toISOString() } }] },
      { sort: ORDER }
    ),
  create: (doc) => announcements.insert(doc),
  update: (id, patch) => announcements.updateById(id, patch),
  remove: (id) => announcements.deleteById(id),
};
