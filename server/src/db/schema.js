/**
 * One description of the data model, shared by both storage backends.
 *
 * COLLECTIONS        names the files (JSON) / collections (Mongo)
 * UNIQUE             the constraints both backends enforce identically
 * MONGO_INDEXES      extra non-unique indexes that only matter for Mongo queries
 *
 * The unique constraints are the real fix for double bookings: the JSON store
 * checks them in memory, MongoDB enforces them with a unique index, so two
 * concurrent requests can never both take the same 15-minute bucket.
 */
const COLLECTIONS = [
  'users',
  'libraries',
  'floors',
  'zones',
  'seats',
  'rooms',
  'bookings',
  'bookingSlots',
  'accessRequests',
  'auditLogs',
  'announcements',
];

/**
 * Sparse by nature: a constraint is skipped when any key is null/undefined, so
 * staff (no roll number) and students (no email) can coexist.
 */
const UNIQUE = {
  users: [['emailLower'], ['rollKey']],
  seats: [['floorId', 'label'], ['floorId', 'x', 'y']],
  bookingSlots: [['resourceId', 'bucketStart']],
};

const MONGO_INDEXES = {
  users: [{ key: { role: 1 } }],
  seats: [{ key: { floorId: 1, zoneId: 1 } }, { key: { libraryId: 1 } }],
  floors: [{ key: { libraryId: 1, order: 1 } }],
  zones: [{ key: { floorId: 1 } }, { key: { libraryId: 1 } }],
  rooms: [{ key: { floorId: 1 } }],
  bookings: [
    { key: { userId: 1, start: -1 } },
    { key: { resourceId: 1, status: 1, start: 1, end: 1 } },
    { key: { status: 1, start: 1 } },
  ],
  bookingSlots: [{ key: { bookingId: 1 } }],
  accessRequests: [{ key: { userId: 1, zoneId: 1, status: 1 } }],
  auditLogs: [{ key: { createdAt: -1 } }],
  announcements: [{ key: { pinned: -1, createdAt: -1 } }],
};

/** Mongo index documents for one collection, unique constraints included. */
function indexSpecs(name) {
  const specs = (MONGO_INDEXES[name] || []).map((index) => ({ ...index }));
  for (const fields of UNIQUE[name] || []) {
    const key = fields.reduce((acc, field) => {
      acc[field] = 1;
      return acc;
    }, {});
    specs.push({
      key,
      unique: true,
      // Partial indexes: Mongo skips documents where the field is missing or
      // null, matching the sparse behaviour of the JSON store.
      partialFilterExpression: fields.reduce((acc, field) => {
        acc[field] = { $type: 'string' };
        return acc;
      }, {}),
    });
  }
  return specs;
}

/** True when every key of a unique constraint has a usable value. */
function shouldCheckUnique(doc, fields) {
  return fields.every((field) => doc[field] !== null && doc[field] !== undefined);
}

module.exports = { COLLECTIONS, UNIQUE, MONGO_INDEXES, indexSpecs, shouldCheckUnique };
