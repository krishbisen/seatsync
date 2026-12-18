const { getCollection } = require('../db/jsonStore');

const bookings = getCollection('bookings');

const ACTIVE_STATUSES = ['booked', 'checked_in'];

module.exports = {
  collection: bookings,
  findById: (id) => bookings.findById(id),
  create: (doc) => bookings.insert(doc),
  update: (id, patch) => bookings.updateById(id, patch),
  listByUser: (userId) =>
    bookings.find((b) => b.userId === userId).sort((a, b) => b.start.localeCompare(a.start)),
  listAll: () => bookings.find().sort((a, b) => b.start.localeCompare(a.start)),
  listByResource: (resourceId) => bookings.find((b) => b.resourceId === resourceId),
  listActiveForResource: (resourceId) =>
    bookings.find((b) => b.resourceId === resourceId && ACTIVE_STATUSES.includes(b.status)),
  /** Active bookings that share any instant with [start, end). */
  findOverlaps(resourceId, start, end, excludeId) {
    return bookings.find(
      (b) =>
        b.resourceId === resourceId &&
        b._id !== excludeId &&
        ACTIVE_STATUSES.includes(b.status) &&
        b.start < end &&
        b.end > start
    );
  },
  findUserOverlaps(userId, resourceType, start, end, excludeId) {
    return bookings.find(
      (b) =>
        b.userId === userId &&
        b.resourceType === resourceType &&
        b._id !== excludeId &&
        ACTIVE_STATUSES.includes(b.status) &&
        b.start < end &&
        b.end > start
    );
  },
  ACTIVE_STATUSES,
};
