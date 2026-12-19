const { collection } = require('../db/store');

const requests = collection('accessRequests');

const NEWEST_FIRST = [{ createdAt: -1 }];

module.exports = {
  collection: requests,
  findById: (id) => requests.findById(id),
  findApprovedFor: (userId, zoneId) =>
    requests.findOne({ userId, zoneId, status: 'approved' }),
  findPendingFor: (userId, zoneId) => requests.findOne({ userId, zoneId, status: 'pending' }),
  create: (doc) => requests.insert(doc),
  update: (id, patch) => requests.updateById(id, patch),
  listByUser: (userId) => requests.find({ userId }, { sort: NEWEST_FIRST }),
  listAll: () => requests.find({}, { sort: NEWEST_FIRST }),
  listByStatus: (status) => requests.find({ status }, { sort: NEWEST_FIRST }),
  listPending: () => requests.find({ status: 'pending' }, { sort: NEWEST_FIRST }),
};
