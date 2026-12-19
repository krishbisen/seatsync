const { collection } = require('../db/store');

const slots = collection('bookingSlots');

/**
 * One document per occupied 15-minute bucket, unique on (resourceId, bucketStart).
 * This is what makes partial overlaps impossible: 10:00-11:00 and 10:30-11:30
 * share the 10:30 and 10:45 buckets, so the second insert must fail.
 *
 * The JSON store checks the constraint in memory, MongoDB enforces it with a
 * real unique index — either way a clash surfaces as a 11000 error, so the
 * rollback branches in bookingService stay meaningful instead of decorative.
 */
module.exports = {
  collection: slots,
  findClash(resourceId, bucketStarts, excludeBookingId) {
    const filter = { resourceId, bucketStart: { $in: bucketStarts } };
    if (excludeBookingId) filter.bookingId = { $ne: excludeBookingId };
    return slots.findOne(filter);
  },
  insertMany: (docs) => slots.insertMany(docs),
  removeByBooking: (bookingId) => slots.deleteWhere({ bookingId }),
  listByResource: (resourceId) => slots.find({ resourceId }),
  count: (filter = {}) => slots.count(filter),
};
