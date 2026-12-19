const { collection } = require('../db/store');

  const seats = collection('seats');

module.exports = {
  collection: seats,
  findById: (id) => seats.findById(id),
  listByFloor: (floorId) => seats.find({ floorId }),
  listByZone: (zoneId) => seats.find({ zoneId }),
  listByLibrary: (libraryId) => seats.find({ libraryId }),
  findInLibrary: (libraryId, filter = {}) => seats.find({ libraryId, ...filter }),
  create: (doc) => seats.insert(doc),
  createMany: (docs) => seats.insertMany(docs),
  update: (id, patch) => seats.updateById(id, patch),
  remove: (id) => seats.deleteById(id),
  removeByFloor: (floorId) => seats.deleteWhere({ floorId }),
  count: (filter = {}) => seats.count(filter),
};
