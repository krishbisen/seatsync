const { collection } = require('../db/store');

const bookings = collection('bookings');

const ACTIVE_STATUSES = ['booked', 'checked_in'];
const START_DESC = [{ start: -1 }];

module.exports = {
  collection: bookings,
  ACTIVE_STATUSES,
  findById: (id) => bookings.findById(id),
  create: (doc) => bookings.insert(doc),
  update: (id, patch) => bookings.updateById(id, patch),
  /** Atomic transition used by the auto-release sweep. */
  updateIfStatus: (id, expectedStatus, patch) =>
    bookings.updateOne({ _id: id, status: expectedStatus }, patch),
  listByUser: (userId, { limit } = {}) => bookings.find({ userId }, { sort: START_DESC, limit }),
  listAll: () => bookings.find({}, { sort: START_DESC }),
  listByResource: (resourceId) => bookings.find({ resourceId }),
  listActiveForResource: (resourceId) =>
    bookings.find({ resourceId, status: { $in: ACTIVE_STATUSES } }),
  listActive: () => bookings.find({ status: { $in: ACTIVE_STATUSES } }),
  listInWindow: (startIso, endIso, extra = {}) =>
    bookings.find({ ...extra, start: { $lt: endIso }, end: { $gt: startIso } }),
  countForUser: (userId, filter = {}) => bookings.count({ userId, ...filter }),
  /** Active bookings that share any instant with [start, end). */
  findOverlaps(resourceId, start, end, excludeId) {
    const filter = { resourceId, status: { $in: ACTIVE_STATUSES }, start: { $lt: end }, end: { $gt: start } };
    if (excludeId) filter._id = { $ne: excludeId };
    return bookings.find(filter);
  },
  findUserOverlaps(userId, resourceType, start, end, excludeId) {
    const filter = {
      userId,
      resourceType,
      status: { $in: ACTIVE_STATUSES },
      start: { $lt: end },
      end: { $gt: start },
    };
    if (excludeId) filter._id = { $ne: excludeId };
    return bookings.find(filter);
  },
};
