const User = require('../models/User');
const Library = require('../models/Library');
const ApiError = require('../utils/ApiError');

const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULTS = {
  strikeLimit: 3,
  suspensionHours: 24,
  strikeWindowDays: 30,
};

async function settings() {
  const library = await Library.primary();
  return { ...DEFAULTS, ...(library?.settings || {}) };
}

/** Strikes decay by age, so no counter has to be mutated or reset. */
function activeStrikes(user, now = new Date(), windowDays = 30) {
  if (!user?.strikes?.length) return [];
  const windowMs = (windowDays || 30) * DAY_MS;
  return user.strikes.filter((s) => now.getTime() - new Date(s.issuedAt).getTime() <= windowMs);
}

function assertNotSuspended(user, now = new Date()) {
  if (user.suspendedUntil && new Date(user.suspendedUntil) > now) {
    throw new ApiError(
      403,
      `Account is suspended until ${new Date(user.suspendedUntil).toISOString()} for repeated no-shows`,
      'FORBIDDEN'
    );
  }
}

/**
 * Record a strike. Because suspension is derived from active strikes, it is
 * never trusted from a client and never decremented by hand.
 */
async function applyStrike(userId, { reason, bookingId = null, now = new Date() }) {
  const user = await User.findById(userId);
  if (!user) return null;

  const cfg = await settings();
  const windowMs = (cfg.strikeWindowDays || 30) * DAY_MS;
  const strikes = [
    ...activeStrikes(user, now, cfg.strikeWindowDays),
    { reason, issuedAt: now.toISOString(), bookingId },
  ].filter((s) => now.getTime() - new Date(s.issuedAt).getTime() <= windowMs);

  const patch = { strikes };
  if (strikes.length >= (cfg.strikeLimit || 3)) {
    patch.suspendedUntil = new Date(
      now.getTime() + (cfg.suspensionHours || 24) * 60 * 60 * 1000
    ).toISOString();
  }
  return User.update(userId, patch);
}

/** Called by the cron job; suspensions expire on their own timestamp. */
async function liftExpiredSuspensions(now = new Date()) {
  const candidates = await User.list({ suspendedUntil: { $ne: null } });
  const due = candidates.filter((u) => u.suspendedUntil && new Date(u.suspendedUntil) <= now);
  await Promise.all(due.map((u) => User.update(u._id, { suspendedUntil: null })));
  return due.length;
}

module.exports = {
  activeStrikes,
  assertNotSuspended,
  applyStrike,
  liftExpiredSuspensions,
  settings,
};
