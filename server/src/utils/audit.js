const AuditLog = require('../models/AuditLog');

/** Every librarian/admin mutation is recorded; failures never block the action. */
function audit(req, action, target, meta) {
  try {
    if (!req.user) return;
    AuditLog.record({
      actorId: req.user._id,
      actorName: req.user.name,
      action,
      target: target || null,
      meta: meta || null,
    });
  } catch (err) {
    console.warn('[audit] failed to record', action, err.message);
  }
}

module.exports = audit;
