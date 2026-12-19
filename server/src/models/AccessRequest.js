const { getCollection } = require('../db/jsonStore');

const requests = getCollection('accessRequests');

module.exports = {
  collection: requests,
  findById: (id) => requests.findById(id),
  findApprovedFor: (userId, zoneId) =>
    requests.findOne((r) => r.userId === userId && r.zoneId === zoneId && r.status === 'approved'),
  findPendingFor: (userId, zoneId) =>
    requests.findOne((r) => r.userId === userId && r.zoneId === zoneId && r.status === 'pending'),
  create: (doc) => requests.insert(doc),
  update: (id, patch) => requests.updateById(id, patch),
  listByUser: (userId) => requests.find((r) => r.userId === userId),
  listAll: () => requests.find().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  listPending: () => requests.find((r) => r.status === 'pending'),
};
