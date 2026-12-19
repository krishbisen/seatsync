const AuditLog = require('../models/AuditLog');

/**
 * Every librarian/admin mutation is recorded. The write is fire-and-forget: a
 * logging failure must never fail the action the user asked for.
 */
function audit(req, action, target, meta) {
  if (!req.user) return;
  AuditLog.record({
    actorId: req.user._id,
    actorName: req.user.name,
    action,
    target: target || null,
    meta: meta || null,
  }).catch((err) => console.warn('[audit] failed to record', action, err.message));
}

module.exports = audit;
