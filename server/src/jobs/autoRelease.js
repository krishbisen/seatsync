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
 */
function runAutoRelease(now = new Date()) {
  const library = Library.primary();
  const libraryGrace = library?.settings?.graceMinutes ?? DEFAULT_GRACE_MINUTES;
  const results = { noShows: 0, completed: 0, suspensionsLifted: 0, releasedSlots: 0 };

  const active = Booking.collection.find((b) => Booking.ACTIVE_STATUSES.includes(b.status));

  for (const booking of active) {
    const zone = Zone.findById(booking.zoneId);
    const grace = zone?.rules?.graceMinutes ?? libraryGrace;
    const start = new Date(booking.start);
    const end = new Date(booking.end);

    if (booking.status === 'booked' && now.getTime() >= end.getTime()) {
      Booking.update(booking._id, { status: 'completed', completedAt: now.toISOString() });
      results.releasedSlots += BookingSlot.removeByBooking(booking._id);
      results.completed += 1;
      continue;
    }

    if (
      booking.status === 'booked' &&
      !booking.checkedInAt &&
      now.getTime() > start.getTime() + grace * 60 * 1000
    ) {
      Booking.update(booking._id, { status: 'no_show', noShowAt: now.toISOString() });
      results.releasedSlots += BookingSlot.removeByBooking(booking._id);
      strikeService.applyStrike(booking.userId, {
        reason: 'no_show',
        bookingId: booking._id,
        now,
      });
      results.noShows += 1;
      continue;
    }

    if (now.getTime() >= end.getTime()) {
      Booking.update(booking._id, { status: 'completed', completedAt: now.toISOString() });
      results.releasedSlots += BookingSlot.removeByBooking(booking._id);
      results.completed += 1;
    }
  }

  results.suspensionsLifted = strikeService.liftExpiredSuspensions(now);
  return results;
}

let timer = null;

function startAutoRelease() {
  if (timer) return timer;
  timer = setInterval(() => {
    try {
      const result = runAutoRelease();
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
