const env = require('../config/env');
const Booking = require('../models/Booking');
const BookingSlot = require('../models/BookingSlot');
const Zone = require('../models/Zone');
const Library = require('../models/Library');
const strikeService = require('../services/strikeService');

const DEFAULT_GRACE_MINUTES = 15;

/**
 * One sweep of the booking lifecycle:
 *  - booked + past (start + grace) with no check-in -> no_show + strike
 *  - any active booking past its end     -> completed
 * Expired suspensions are lifted in the same pass.
 *
 * Both transitions use a conditional update (status must still be the expected
 * one), so two API instances can run the sweep at once without double-striking.
 */
async function runAutoRelease(now = new Date()) {
  const library = await Library.primary();
  const libraryGrace = library?.settings?.graceMinutes ?? DEFAULT_GRACE_MINUTES;
  const results = { noShows: 0, completed: 0, suspensionsLifted: 0, releasedSlots: 0 };

  const active = await Booking.listActive();
  const zoneCache = new Map();
  const graceFor = async (zoneId) => {
    if (!zoneId) return libraryGrace;
    if (!zoneCache.has(zoneId)) {
      const zone = await Zone.findById(zoneId);
      zoneCache.set(zoneId, zone?.rules?.graceMinutes ?? libraryGrace);
    }
    return zoneCache.get(zoneId);
  };

  for (const booking of active) {
    const grace = await graceFor(booking.zoneId);
    const start = new Date(booking.start);
    const end = new Date(booking.end);

    // A booking that was never checked in is a no-show even if the server was
    // asleep past its end. Check this before the "completed" branch so a
    // suspended/restarted instance cannot launder a no-show into a completion.
    if (booking.status === 'booked' && !booking.checkedInAt && now.getTime() > start.getTime() + grace * 60 * 1000) {
      const updated = await Booking.updateIfStatus(booking._id, 'booked', {
        status: 'no_show',
        noShowAt: now.toISOString(),
      });
      if (!updated) continue; // another instance already handled this booking
      results.releasedSlots += await BookingSlot.removeByBooking(booking._id);
      await strikeService.applyStrike(booking.userId, {
        reason: 'no_show',
        bookingId: booking._id,
        now,
      });
      results.noShows += 1;
      continue;
    }

    if (now.getTime() >= end.getTime()) {
      const updated = await Booking.updateIfStatus(booking._id, booking.status, {
        status: 'completed',
        completedAt: now.toISOString(),
      });
      if (!updated) continue;
      results.releasedSlots += await BookingSlot.removeByBooking(booking._id);
      results.completed += 1;
    }
  }

  results.suspensionsLifted = await strikeService.liftExpiredSuspensions(now);
  return results;
}

let timer = null;

function startAutoRelease() {
  if (timer) return timer;
  timer = setInterval(async () => {
    try {
      const result = await runAutoRelease();
      if (result.noShows || result.completed || result.suspensionsLifted) {
        console.log(
          `[autoRelease] no-shows=${result.noShows} completed=${result.completed} ` +
            `slotsReleased=${result.releasedSlots} suspensionsLifted=${result.suspensionsLifted}`
        );
      }
    } catch (err) {
      console.error('[autoRelease] sweep failed', err);
    }
  }, env.autoReleaseIntervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

function stopAutoRelease() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { runAutoRelease, startAutoRelease, stopAutoRelease };
