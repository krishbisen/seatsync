const { getCollection } = require('../db/jsonStore');

const zones = getCollection('zones');

module.exports = {
  collection: zones,
  findById: (id) => zones.findById(id),
  listByLibrary: (libraryId) => zones.find((z) => z.libraryId === libraryId),
  listByFloor: (floorId) => zones.find((z) => z.floorId === floorId),
  create: (doc) => zones.insert(doc),
  update: (id, patch) => zones.updateById(id, patch),
  remove: (id) => zones.deleteById(id),
};
