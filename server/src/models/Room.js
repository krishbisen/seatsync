const { collection } = require('../db/store');

const rooms = collection('rooms');

module.exports = {
  collection: rooms,
  findById: (id) => rooms.findById(id),
  listByFloor: (floorId) => rooms.find({ floorId }),
  create: (doc) => rooms.insert(doc),
  update: (id, patch) => rooms.updateById(id, patch),
  remove: (id) => rooms.deleteById(id),
};
