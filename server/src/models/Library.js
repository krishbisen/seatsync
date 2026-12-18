const { getCollection } = require('../db/jsonStore');

const libraries = getCollection('libraries');

module.exports = {
  collection: libraries,
  findById: (id) => libraries.findById(id),
  primary: () => libraries.findOne(() => true),
  update: (id, patch) => libraries.updateById(id, patch),
};
