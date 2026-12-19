const { getCollection } = require('../db/jsonStore');

const announcements = getCollection('announcements');

module.exports = {
  collection: announcements,
  findById: (id) => announcements.findById(id),
  list: () =>
    announcements
      .find()
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          b.createdAt.localeCompare(a.createdAt)
      ),
  active: (now = new Date()) =>
    announcements
      .find((row) => !row.expiresAt || new Date(row.expiresAt) > now)
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          b.createdAt.localeCompare(a.createdAt)
      ),
  create: (doc) => announcements.insert(doc),
  update: (id, patch) => announcements.updateById(id, patch),
  remove: (id) => announcements.deleteById(id),
};
