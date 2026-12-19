const User = require('../models/User');
const Booking = require('../models/Booking');
const AuditLog = require('../models/AuditLog');
const statsService = require('../services/statsService');
const strikeService = require('../services/strikeService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendOk } = require('../utils/response');

const stats = asyncHandler((req, res) => sendOk(res, statsService.overview()));

const reports = asyncHandler((req, res) => sendOk(res, statsService.reports()));

const members = asyncHandler((req, res) => {
  const search = String(req.query.search || '').toLowerCase();
  const activeBookings = Booking.collection.find((b) =>
    Booking.ACTIVE_STATUSES.includes(b.status)
  );

  const rows = User.list()
    .filter((u) => {
      if (!search) return true;
      return (
        u.name.toLowerCase().includes(search) ||
        u.email.toLowerCase().includes(search) ||
        String(u.memberId || '').toLowerCase().includes(search)
      );
    })
    .map((u) => ({
      ...User.publicView(u),
      activeBookings: activeBookings.filter((b) => b.userId === u._id).length,
      activeStrikes: strikeService.activeStrikes(u).length,
      isSuspended: Boolean(u.suspendedUntil && new Date(u.suspendedUntil) > new Date()),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return sendOk(res, rows);
});

const suspendMember = asyncHandler((req, res) => {
  const target = User.findById(req.params.id);
  if (!target) throw new ApiError(404, 'Member not found');
  if (target._id === req.user._id) {
    throw new ApiError(403, 'You cannot suspend your own account', 'FORBIDDEN');
  }
  if (target.role === 'admin') {
    throw new ApiError(403, 'Admin accounts cannot be suspended', 'FORBIDDEN');
  }
  if (req.user.role === 'librarian' && target.role !== 'student') {
    throw new ApiError(403, 'Only an admin can suspend staff accounts', 'FORBIDDEN');
  }

  const suspendedUntil = new Date(Date.now() + req.body.hours * 3600000).toISOString();
  const updated = User.update(target._id, { suspendedUntil });
  audit(req, 'member.suspend', target._id, { hours: req.body.hours });
  return sendOk(res, User.publicView(updated));
});

const unsuspendMember = asyncHandler((req, res) => {
  const target = User.findById(req.params.id);
  if (!target) throw new ApiError(404, 'Member not found');
  if (req.user.role === 'librarian' && target.role !== 'student') {
    throw new ApiError(403, 'Only an admin can reinstate staff accounts', 'FORBIDDEN');
  }

  const updated = User.update(target._id, { suspendedUntil: null, strikes: [] });
  audit(req, 'member.unsuspend', target._id);
  return sendOk(res, User.publicView(updated));
});

const auditLogs = asyncHandler((req, res) =>
  sendOk(res, AuditLog.list(Math.min(Number(req.query.limit) || 50, 200)))
);

module.exports = { stats, reports, members, suspendMember, unsuspendMember, auditLogs };
