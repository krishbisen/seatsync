const { getCollection } = require('../db/jsonStore');

const floors = getCollection('floors');

module.exports = {
  collection: floors,
  findById: (id) => floors.findById(id),
  listByLibrary: (libraryId) =>
    floors.find((f) => f.libraryId === libraryId).sort((a, b) => a.order - b.order),
  create: (doc) => floors.insert(doc),
  update: (id, patch) => floors.updateById(id, patch),
  remove: (id) => floors.deleteById(id),
};
