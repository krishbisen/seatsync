const { getCollection } = require('../db/jsonStore');

const logs = getCollection('auditLogs');

module.exports = {
  collection: logs,
  record: ({ actorId, actorName, action, target, meta }) =>
    logs.insert({ actorId, actorName, action, target, meta: meta || null }),
  list: (limit = 50) =>
    logs
      .find()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit),
};
