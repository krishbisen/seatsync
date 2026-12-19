const { collection } = require('../db/store');

const zones = collection('zones');

module.exports = {
  collection: zones,
  findById: (id) => zones.findById(id),
  listByLibrary: (libraryId) => zones.find({ libraryId }),
  listByFloor: (floorId) => zones.find({ floorId }),
  create: (doc) => zones.insert(doc),
  update: (id, patch) => zones.updateById(id, patch),
  remove: (id) => zones.deleteById(id),
};
