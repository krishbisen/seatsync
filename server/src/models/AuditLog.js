const { collection } = require('../db/store');

const logs = collection('auditLogs');

module.exports = {
  collection: logs,
  record: ({ actorId, actorName, action, target, meta }) =>
    logs.insert({ actorId, actorName, action, target, meta: meta || null }),
  list: (limit = 50) => logs.find({}, { sort: [{ createdAt: -1 }], limit }),
};
