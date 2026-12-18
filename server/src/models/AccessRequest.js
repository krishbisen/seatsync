const { getCollection } = require('../db/jsonStore');

const requests = getCollection('accessRequests');

module.exports = {
  collection: requests,
  findApprovedFor: (userId, zoneId) =>
    requests.findOne(
      (r) => r.userId === userId && r.zoneId === zoneId && r.status === 'approved'
    ),
  create: (doc) => requests.insert(doc),
  listByUser: (userId) => requests.find((r) => r.userId === userId),
};
