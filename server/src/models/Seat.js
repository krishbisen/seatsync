const { getCollection } = require('../db/jsonStore');

const seats = getCollection('seats');

module.exports = {
  collection: seats,
  findById: (id) => seats.findById(id),
  listByFloor: (floorId) => seats.find((s) => s.floorId === floorId),
  listByZone: (zoneId) => seats.find((s) => s.zoneId === zoneId),
  listByLibrary: (libraryId) => seats.find((s) => s.libraryId === libraryId),
  create: (doc) => seats.insert(doc),
  createMany: (docs) => seats.insertMany(docs),
  update: (id, patch) => seats.updateById(id, patch),
  remove: (id) => seats.deleteById(id),
  removeByFloor: (floorId) => seats.deleteWhere((s) => s.floorId === floorId),
};
