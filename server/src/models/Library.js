const { collection } = require('../db/store');

const libraries = collection('libraries');

module.exports = {
  collection: libraries,
  findById: (id) => libraries.findById(id),
  primary: () => libraries.findOne({}, { sort: [{ createdAt: 1 }] }),
  create: (doc) => libraries.insert(doc),
  update: (id, patch) => libraries.updateById(id, patch),
};
