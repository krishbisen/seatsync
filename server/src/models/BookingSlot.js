const { getCollection } = require('../db/jsonStore');

const slots = getCollection('bookingSlots');

/**
 * One document per occupied 15-minute bucket, unique on (resourceId, bucketStart).
 * This is what makes partial overlaps impossible: 10:00-11:00 and 10:30-11:30
 * share the 10:30 and 10:45 buckets, so the second insert must fail.
 */
module.exports = {
  collection: slots,
  findClash(resourceId, bucketStarts, excludeBookingId) {
    const wanted = new Set(bucketStarts);
    return slots.findOne(
      (s) => s.resourceId === resourceId && s.bookingId !== excludeBookingId && wanted.has(s.bucketStart)
    );
  },
  insertMany: (docs) => slots.insertMany(docs),
  removeByBooking: (bookingId) => slots.deleteWhere((s) => s.bookingId === bookingId),
  listByResource: (resourceId) => slots.find((s) => s.resourceId === resourceId),
};
