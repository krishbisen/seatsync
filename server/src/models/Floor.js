const { collection } = require('../db/store');

const floors = collection('floors');

module.exports = {
  collection: floors,
  findById: (id) => floors.findById(id),
  listByLibrary: (libraryId) => floors.find({ libraryId }, { sort: [{ order: 1 }] }),
  create: (doc) => floors.insert(doc),
  update: (id, patch) => floors.updateById(id, patch),
  remove: (id) => floors.deleteById(id),
};
