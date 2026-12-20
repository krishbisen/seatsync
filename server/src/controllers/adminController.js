const User = require('../models/User');
const Booking = require('../models/Booking');
const AuditLog = require('../models/AuditLog');
const statsService = require('../services/statsService');
const strikeService = require('../services/strikeService');
const authService = require('../services/authService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendOk } = require('../utils/response');

const stats = asyncHandler(async (req, res) => sendOk(res, await statsService.overview()));

const reports = asyncHandler(async (req, res) => sendOk(res, await statsService.reports()));

const members = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').toLowerCase();
  const [users, activeBookings] = await Promise.all([User.list(), Booking.listActive()]);

  const rows = users
    .filter((u) => {
      if (!search) return true;
      return (
        String(u.name || '').toLowerCase().includes(search) ||
        String(u.email || '').toLowerCase().includes(search) ||
        String(u.rollNo || '').toLowerCase().includes(search) ||
        String(u.memberId || '').toLowerCase().includes(search)
      );
    })
    .map((u) => ({
      ...User.publicView(u),
      activeBookings: activeBookings.filter((b) => b.userId === u._id).length,
      activeStrikes: strikeService.activeStrikes(u).length,
      isSuspended: Boolean(u.suspendedUntil && new Date(u.suspendedUntil) > new Date()),
    }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));

  return sendOk(res, rows);
});

const suspendMember = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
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
  const updated = await User.update(target._id, { suspendedUntil });
  audit(req, 'member.suspend', target._id, { hours: req.body.hours });
  return sendOk(res, User.publicView(updated));
});

const unsuspendMember = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw new ApiError(404, 'Member not found');
  if (req.user.role === 'librarian' && target.role !== 'student') {
    throw new ApiError(403, 'Only an admin can reinstate staff accounts', 'FORBIDDEN');
  }

  const updated = await User.update(target._id, { suspendedUntil: null, strikes: [] });
  audit(req, 'member.unsuspend', target._id);
  return sendOk(res, User.publicView(updated));
});

const auditLogs = asyncHandler(async (req, res) =>
  sendOk(res, await AuditLog.list(Math.min(Number(req.query.limit) || 50, 200)))
);

const resetPin = asyncHandler(async (req, res) => {
  const { user, pin } = await authService.resetPin(req.params.id);
  audit(req, 'member.pin', req.params.id, { name: user.name });
  // The plain PIN is shown once, like a password reset.
  return sendOk(res, { member: user, pin });
});

module.exports = {
  stats,
  reports,
  members,
  suspendMember,
  unsuspendMember,
  resetPin,
  auditLogs,
};
