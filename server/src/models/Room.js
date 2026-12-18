const { getCollection } = require('../db/jsonStore');

const rooms = getCollection('rooms');

module.exports = {
  collection: rooms,
  findById: (id) => rooms.findById(id),
  listByFloor: (floorId) => rooms.find((r) => r.floorId === floorId),
  create: (doc) => rooms.insert(doc),
  update: (id, patch) => rooms.updateById(id, patch),
  remove: (id) => rooms.deleteById(id),
};
