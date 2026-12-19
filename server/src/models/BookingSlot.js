const { getCollection } = require('../db/jsonStore');

const slots = getCollection('bookingSlots');

/**
 * One document per occupied 15-minute bucket, unique on (resourceId, bucketStart).
 * This is what makes partial overlaps impossible: 10:00-11:00 and 10:30-11:30
 * share the 10:30 and 10:45 buckets, so the second insert must fail.
 *
 * The JSON store has no database index, so uniqueness is enforced here before
 * the rows are written. That keeps the rollback branches in bookingService real
 * instead of decorative.
 */
function duplicateSlotError() {
  const err = new Error('A slot for this resource is already taken');
  err.code = 11000;
  return err;
}

module.exports = {
  collection: slots,
  findClash(resourceId, bucketStarts, excludeBookingId) {
    const wanted = new Set(bucketStarts);
    return slots.findOne(
      (s) =>
        s.resourceId === resourceId &&
        s.bookingId !== excludeBookingId &&
        wanted.has(s.bucketStart)
    );
  },
  insertMany(docs) {
    const pending = new Set();
    for (const doc of docs) {
      const key = `${doc.resourceId}:${doc.bucketStart}`;
      if (pending.has(key)) throw duplicateSlotError();
      pending.add(key);
      const clash = slots.findOne(
        (row) =>
          row.resourceId === doc.resourceId &&
          row.bucketStart === doc.bucketStart &&
          row.bookingId !== doc.bookingId
      );
      if (clash) throw duplicateSlotError();
    }
    return slots.insertMany(docs);
  },
  removeByBooking: (bookingId) => slots.deleteWhere((s) => s.bookingId === bookingId),
  listByResource: (resourceId) => slots.find((s) => s.resourceId === resourceId),
};
