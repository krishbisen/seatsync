const Library = require('../models/Library');
const Floor = require('../models/Floor');
const Zone = require('../models/Zone');
const Seat = require('../models/Seat');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const BookingSlot = require('../models/BookingSlot');
const AccessRequest = require('../models/AccessRequest');
const ApiError = require('../utils/ApiError');
const { withLock } = require('../db/store');
const env = require('../config/env');
const {
  MINUTE,
  toDate,
  minutesBetween,
  bucketsFor,
  parseTimeToMinutes,
  minutesOfDayInZone,
  dayKeyInZone,
  dayBoundsInZone,
  isQuarterAligned,
  daysBetween,
} = require('../utils/time');
const strikeService = require('./strikeService');

const DEFAULT_SETTINGS = {
  maxHoursPerDay: 6,
  // Three sessions per member per day; the count is scoped to the library day,
  // so it resets by itself at midnight (no job or manual reset needed).
  maxBookingsPerDay: 3,
  maxDurationMins: 240,
  // A session is at least an hour, booked at least an hour ahead, and the
  // check-in window is ten minutes either side of the start.
  minDurationMins: 60,
  minLeadMinutes: 60,
  checkInWindowMins: 10,
  graceMinutes: 10,
  strikeLimit: 3,
  suspensionHours: 24,
  strikeWindowDays: 30,
  maxAdvanceDays: 14,
  maxActiveBookings: 6,
  lateCancelMins: 30,
  openHours: { open: '06:00', close: '23:00' },
  examMode: { enabled: false, maxDurationMins: 60, maxHoursPerDay: 2 },
};

const ALL_ROLES = ['student', 'librarian', 'admin'];
const QUOTA_STATUSES = ['booked', 'checked_in', 'completed'];

async function libraryContext() {
  const library = await Library.primary();
  if (!library) throw new ApiError(500, 'Library is not configured');

  const settings = {
    ...DEFAULT_SETTINGS,
    ...(library.settings || {}),
    openHours: library.settings?.openHours || library.openHours || DEFAULT_SETTINGS.openHours,
  };

  return {
    library,
    settings,
    timeZone: library.timezone || env.defaultTimezone,
  };
}

/**
 * Rule precedence lives here and nowhere else:
 * library defaults -> zone overrides -> exam mode (library-wide, wins last).
 */
function resolveRules(settings, zone) {
  const merged = {
    maxDurationMins: settings.maxDurationMins,
    minDurationMins: settings.minDurationMins,
    maxHoursPerDay: settings.maxHoursPerDay,
    maxBookingsPerDay: settings.maxBookingsPerDay,
    minLeadMinutes: settings.minLeadMinutes,
    checkInWindowMins: settings.checkInWindowMins,
    graceMinutes: settings.graceMinutes,
    maxAdvanceDays: settings.maxAdvanceDays,
    maxActiveBookings: settings.maxActiveBookings,
    lateCancelMins: settings.lateCancelMins,
    requiresApproval: false,
    allowedRoles: ALL_ROLES,
    openHours: settings.openHours,
  };

  const zoneRules = zone?.rules || {};
  for (const [key, value] of Object.entries(zoneRules)) {
    if (value !== undefined && value !== null) merged[key] = value;
  }

  const exam = settings.examMode || {};
  if (exam.enabled) {
    merged.maxDurationMins = exam.maxDurationMins ?? 60;
    merged.maxHoursPerDay = exam.maxHoursPerDay ?? 2;
    // Exam mode tightens the ceiling only: the one-hour minimum still applies.
  }
  return merged;
}

async function resolveResource(resourceType, resourceId) {
  if (resourceType === 'room') {
    const room = await Room.findById(resourceId);
    if (!room) throw new ApiError(404, 'Room not found');
    const [zone, floor] = await Promise.all([Zone.findById(room.zoneId), Floor.findById(room.floorId)]);
    return {
      resource: room,
      zone,
      floor,
      label: room.name,
      resourceType: 'room',
    };
  }

  const seat = await Seat.findById(resourceId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  const [zone, floor] = await Promise.all([Zone.findById(seat.zoneId), Floor.findById(seat.floorId)]);
  if (!zone) throw new ApiError(409, 'This seat is not attached to a zone', 'BOOKING_CONFLICT');
  return {
    resource: seat,
    zone,
    floor,
    label: seat.label,
    resourceType: 'seat',
  };
}

function assertOpenHours(startDate, endDate, openHours, timeZone) {
  const open = parseTimeToMinutes(openHours?.open || '00:00');
  const close = parseTimeToMinutes(openHours?.close || '23:59');
  if (open === null || close === null) return;

  if (dayKeyInZone(startDate, timeZone) !== dayKeyInZone(endDate, timeZone)) {
    throw new ApiError(400, 'A booking must start and end on the same day');
  }
  const startMins = minutesOfDayInZone(startDate, timeZone);
  const endMins = minutesOfDayInZone(endDate, timeZone) || 24 * 60;
  if (startMins < open) {
    throw new ApiError(400, `This zone opens at ${openHours.open}`);
  }
  if (endMins > close) {
    throw new ApiError(400, `This zone closes at ${openHours.close}`);
  }
}
async function bookedMinutesOnDay(userId, dayStart, dayEnd, excludeBookingId) {
  const filter = {
    userId,
    status: { $in: QUOTA_STATUSES },
    start: { $lt: dayEnd.toISOString() },
    end: { $gt: dayStart.toISOString() },
  };
  if (excludeBookingId) filter._id = { $ne: excludeBookingId };
  const rows = await Booking.collection.find(filter);
  return rows.reduce((total, b) => {
    const from = Math.max(new Date(b.start).getTime(), dayStart.getTime());
    const to = Math.min(new Date(b.end).getTime(), dayEnd.getTime());
    return total + Math.max(0, Math.round((to - from) / MINUTE));
  }, 0);
}

/**
 * Sessions the member already holds on that library day. Cancellations are not
 * counted, so giving a seat back frees the quota for the same day. Because the
 * window is the library-local day, the quota resets at midnight by itself.
 */
async function bookingsOnDay(userId, dayStart, dayEnd, excludeBookingId) {
  const filter = {
    userId,
    status: { $in: QUOTA_STATUSES },
    start: { $gte: dayStart.toISOString(), $lt: dayEnd.toISOString() },
  };
  if (excludeBookingId) filter._id = { $ne: excludeBookingId };
  return Booking.collection.count(filter);
}

async function decorate(booking) {
  if (!booking) return null;
  const [seat, zone, floor] = await Promise.all([
    booking.resourceType === 'seat' ? Seat.findById(booking.resourceId) : null,
    Zone.findById(booking.zoneId),
    Floor.findById(booking.floorId),
  ]);
  return {
    ...booking,
    seatLabel: seat?.label || booking.seatLabel || null,
    seatFeatures: seat?.features || [],
    zoneName: zone?.name || null,
    zoneColor: zone?.color || null,
    floorName: floor?.name || null,
  };
}

function decorateAll(bookings) {
  return Promise.all(bookings.map((booking) => decorate(booking)));
}

/**
 * Shared window validation for create and extend.
 * Returns parsed dates and the duration in minutes.
 */
function validateWindow({ start, end, rules, now, requireFuture, timeZone, maxAdvanceDays }) {
  const startDate = toDate(start, 'start');
  const endDate = toDate(end, 'end');

  if (endDate <= startDate) throw new ApiError(400, 'End time must be after start time');
  if (!isQuarterAligned(startDate) || !isQuarterAligned(endDate)) {
    throw new ApiError(400, 'Bookings must start and end on a 15-minute boundary');
  }
  if (requireFuture && startDate.getTime() < now.getTime() - 5 * MINUTE) {
    throw new ApiError(400, 'Start time is in the past');
  }
  if (requireFuture) {
    // Reserved seats are locked in advance: the member must book at least
    // `minLeadMinutes` before the session starts.
    const lead = rules.minLeadMinutes ?? 60;
    const earliest = now.getTime() + lead * MINUTE;
    if (startDate.getTime() < earliest) {
      throw new ApiError(
        400,
        `Bookings must be made at least ${lead} minutes before the start time`
      );
    }
  }
  if (maxAdvanceDays && daysBetween(now, startDate) > maxAdvanceDays) {
    throw new ApiError(400, `Bookings can only be made up to ${maxAdvanceDays} days ahead`);
  }

  const durationMins = minutesBetween(startDate, endDate);
  if (durationMins < rules.minDurationMins) {
    throw new ApiError(400, `Minimum booking length is ${rules.minDurationMins} minutes`);
  }
  if (durationMins > rules.maxDurationMins) {
    throw new ApiError(
      400,
      `Maximum booking length for this zone is ${rules.maxDurationMins} minutes`
    );
  }
  assertOpenHours(startDate, endDate, rules.openHours, timeZone);
  return { startDate, endDate, durationMins };
}
async function createBooking({
  user,
  resourceType = 'seat',
  resourceId,
  start,
  end,
  tzOffset: _tzOffset = 0,
  attendees = [],
  now = new Date(),
}) {
  const { library, settings, timeZone } = await libraryContext();
  const { resource, zone, floor, label, resourceType: type } = await resolveResource(
    resourceType,
    resourceId
  );

  if (type === 'seat' && resource.isBlocked) {
    throw new ApiError(409, 'This seat is blocked by the librarian', 'BOOKING_CONFLICT');
  }
  if (!zone) throw new ApiError(409, 'Resource has no zone configured', 'BOOKING_CONFLICT');
  if (zone.bookingMode === 'none') {
    throw new ApiError(400, 'This zone does not accept bookings');
  }

  const rules = resolveRules(settings, zone);
  if (!rules.allowedRoles.includes(user.role)) {
    throw new ApiError(403, 'Your role cannot book in this zone', 'FORBIDDEN');
  }
  strikeService.assertNotSuspended(user, now);

  if (rules.requiresApproval && !(await AccessRequest.findApprovedFor(user._id, zone._id))) {
    throw new ApiError(
      403,
      `${zone.name} requires librarian approval before booking`,
      'FORBIDDEN'
    );
  }

  if (type === 'room') {
    const capacity = zone.capacity || resource.capacity || 1;
    if (attendees.length > capacity) {
      throw new ApiError(400, `Room capacity is ${capacity} attendees`);
    }
  }

  const { startDate, endDate, durationMins } = validateWindow({
    start,
    end,
    rules,
    now,
    requireFuture: true,
    timeZone,
    maxAdvanceDays: rules.maxAdvanceDays,
  });

  const startIso = startDate.toISOString();
  const endIso = endDate.toISOString();

  // Daily quota first: at most three sessions per member per library day, so
  // this is the rule members actually meet. It is re-checked inside the lock.
  const quotaBounds = dayBoundsInZone(startDate, timeZone);
  const bookedThatDay = await bookingsOnDay(user._id, quotaBounds.start, quotaBounds.end);
  if (bookedThatDay >= rules.maxBookingsPerDay) {
    throw new ApiError(
      429,
      `You have used all ${rules.maxBookingsPerDay} bookings for that day — the quota resets tomorrow`,
      'RATE_LIMITED'
    );
  }

  const activeCount = await Booking.countForUser(user._id, {
    status: { $in: Booking.ACTIVE_STATUSES },
    end: { $gt: now.toISOString() },
  });
  if (activeCount >= rules.maxActiveBookings) {
    throw new ApiError(
      429,
      `You already hold ${activeCount} active bookings (limit ${rules.maxActiveBookings})`,
      'RATE_LIMITED'
    );
  }

  const seatClash = await Booking.findOverlaps(resource._id, startIso, endIso);
  if (seatClash.length) {
    throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
  }
  const userClash = await Booking.findUserOverlaps(user._id, type, startIso, endIso);
  if (userClash.length) {
    throw new ApiError(
      409,
      'You already hold an overlapping booking of this type',
      'BOOKING_CONFLICT'
    );
  }

  const booking = await withLock(async () => {
    // Everything that depends on another write is re-checked here. The friendly
    // checks above can race between requests; these cannot.
    const { start: dayStart, end: dayEnd } = dayBoundsInZone(startDate, timeZone);
    const used = await bookedMinutesOnDay(user._id, dayStart, dayEnd, null);
    if (used + durationMins > rules.maxHoursPerDay * 60) {
      throw new ApiError(
        429,
        `Daily limit of ${rules.maxHoursPerDay}h reached (you have ${Math.round(
          used / 60
        )}h booked that day)`,
        'RATE_LIMITED'
      );
    }
    // Re-check the daily booking quota inside the lock so two racing requests
    // cannot both take the third slot.
    if ((await bookingsOnDay(user._id, dayStart, dayEnd)) >= rules.maxBookingsPerDay) {
      throw new ApiError(
        429,
        `You have used all ${rules.maxBookingsPerDay} bookings for that day — the quota resets tomorrow`,
        'RATE_LIMITED'
      );
    }
    if ((await Booking.findUserOverlaps(user._id, type, startIso, endIso)).length) {
      throw new ApiError(
        409,
        'You already hold an overlapping booking of this type',
        'BOOKING_CONFLICT'
      );
    }

    const buckets = bucketsFor(startDate, endDate);
    if ((await Booking.findOverlaps(resource._id, startIso, endIso)).length) {
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }
    if (await BookingSlot.findClash(resource._id, buckets)) {
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }

    const created = await Booking.create({
      userId: user._id,
      userName: user.name,
      libraryId: library._id,
      resourceType: type,
      resourceId: resource._id,
      seat: type === 'seat' ? resource._id : null,
      seatLabel: type === 'seat' ? resource.label : null,
      zoneId: zone._id,
      floorId: floor?._id || null,
      start: startIso,
      end: endIso,
      durationMins,
      status: 'booked',
      checkedInAt: null,
      attendees: type === 'room' ? attendees : [],
    });

    try {
      // The unique index on (resourceId, bucketStart) is the real lock: if a
      // racing request won a bucket, this insert fails and we roll back.
      await BookingSlot.insertMany(
        buckets.map((bucketStart) => ({
          resourceId: resource._id,
          resourceType: type,
          bucketStart,
          bookingId: created._id,
        }))
      );
    } catch (err) {
      await Booking.update(created._id, {
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
      });
      await BookingSlot.removeByBooking(created._id);
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }

    return created;
  });

  return decorate(booking);
}
async function getBooking(bookingId, actor) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');
  const isStaff = ['librarian', 'admin'].includes(actor.role);
  if (booking.userId !== actor._id && !isStaff) {
    throw new ApiError(403, 'You can only view your own bookings', 'FORBIDDEN');
  }
  return decorate(booking);
}

async function cancelBooking({ bookingId, actor, reason = '', now = new Date(), applyPolicy = true }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');

  const isStaff = ['librarian', 'admin'].includes(actor.role);
  if (booking.userId !== actor._id && !isStaff) {
    throw new ApiError(403, 'You can only cancel your own bookings', 'FORBIDDEN');
  }
  if (!Booking.ACTIVE_STATUSES.includes(booking.status)) {
    throw new ApiError(409, `This booking is already ${booking.status}`, 'BOOKING_CONFLICT');
  }

  const { settings } = await libraryContext();
  let lateCancel = false;
  if (applyPolicy && !isStaff && booking.status === 'booked') {
    const lateWindowMs = (settings.lateCancelMins ?? 30) * 60000;
    if (now.getTime() >= new Date(booking.start).getTime() - lateWindowMs) {
      await strikeService.applyStrike(booking.userId, { reason: 'late_cancel', bookingId, now });
      lateCancel = true;
    }
  }

  const updated = await Booking.update(bookingId, {
    status: 'cancelled',
    cancelledAt: now.toISOString(),
    cancelledBy: actor._id,
    cancelReason: reason || null,
  });
  await BookingSlot.removeByBooking(bookingId);
  return { ...(await decorate(updated)), lateCancel };
}

async function checkInBooking({ bookingId, user, now = new Date() }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (booking.userId !== user._id) {
    throw new ApiError(403, 'You can only check in to your own booking', 'FORBIDDEN');
  }
  if (booking.checkedInAt) return decorate(booking);
  if (booking.status !== 'booked') {
    throw new ApiError(
      409,
      `Only a confirmed booking can be checked in (current status: ${booking.status})`,
      'BOOKING_CONFLICT'
    );
  }
  if (now >= new Date(booking.end)) {
    throw new ApiError(409, 'This booking has already ended', 'BOOKING_CONFLICT');
  }
  // Reporting time is tolerated by a few minutes either side of the start.
  const { settings } = await libraryContext();
  const windowMins = settings.checkInWindowMins ?? 10;
  const startMs = new Date(booking.start).getTime();
  const opensAt = new Date(startMs - windowMins * 60000);
  const closesAt = new Date(startMs + windowMins * 60000);
  if (now < opensAt) {
    throw new ApiError(
      400,
      `Check-in opens at ${opensAt.toISOString()} (${windowMins} minutes before the session)`
    );
  }
  if (now > closesAt) {
    throw new ApiError(
      409,
      `The check-in window closed at ${closesAt.toISOString()}; the seat will be released`,
      'BOOKING_CONFLICT'
    );
  }

  const updated = await Booking.update(bookingId, {
    status: 'checked_in',
    checkedInAt: now.toISOString(),
  });
  return decorate(updated);
}

async function extendBooking({ bookingId, user, newEnd, tzOffset: _tzOffset = 0, now = new Date() }) {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');

  const isStaff = ['librarian', 'admin'].includes(user.role);
  if (booking.userId !== user._id && !isStaff) {
    throw new ApiError(403, 'You can only extend your own booking', 'FORBIDDEN');
  }
  if (!Booking.ACTIVE_STATUSES.includes(booking.status)) {
    throw new ApiError(409, `A ${booking.status} booking cannot be extended`, 'BOOKING_CONFLICT');
  }
  if (now >= new Date(booking.end)) {
    throw new ApiError(409, 'This booking has already ended', 'BOOKING_CONFLICT');
  }

  const { settings, timeZone } = await libraryContext();
  const { zone, label } = await resolveResource(booking.resourceType, booking.resourceId);
  const rules = resolveRules(settings, zone);
  strikeService.assertNotSuspended(user, now);

  const { endDate, durationMins } = validateWindow({
    start: booking.start,
    end: newEnd,
    rules,
    now,
    requireFuture: false,
    timeZone,
  });
  if (durationMins <= booking.durationMins) {
    throw new ApiError(400, 'The new end time must be later than the current one');
  }

  const { start: dayStart, end: dayEnd } = dayBoundsInZone(booking.start, timeZone);
  const used = await bookedMinutesOnDay(booking.userId, dayStart, dayEnd, booking._id);
  if (used + durationMins > rules.maxHoursPerDay * 60) {
    throw new ApiError(
      429,
      `Daily limit of ${rules.maxHoursPerDay}h would be exceeded by this extension`,
      'RATE_LIMITED'
    );
  }

  const endIso = endDate.toISOString();
  const oldBuckets = bucketsFor(booking.start, booking.end);
  const newBuckets = bucketsFor(booking.start, endIso);

  const updated = await withLock(async () => {
    if ((await Booking.findOverlaps(booking.resourceId, booking.start, endIso, booking._id)).length) {
      throw new ApiError(409, `${label} is already booked for that extension`, 'BOOKING_CONFLICT');
    }
    if (await BookingSlot.findClash(booking.resourceId, newBuckets, booking._id)) {
      throw new ApiError(409, `${label} is already booked for that extension`, 'BOOKING_CONFLICT');
    }

    await BookingSlot.removeByBooking(booking._id);
    try {
      await BookingSlot.insertMany(
        newBuckets.map((bucketStart) => ({
          resourceId: booking.resourceId,
          resourceType: booking.resourceType,
          bucketStart,
          bookingId: booking._id,
        }))
      );
    } catch (err) {
      await BookingSlot.insertMany(
        oldBuckets.map((bucketStart) => ({
          resourceId: booking.resourceId,
          resourceType: booking.resourceType,
          bucketStart,
          bookingId: booking._id,
        }))
      );
      throw new ApiError(409, `${label} is already booked for that extension`, 'BOOKING_CONFLICT');
    }

    return Booking.update(booking._id, {
      end: endIso,
      durationMins,
      extendedAt: now.toISOString(),
    });
  });

  return decorate(updated);
}
/**
 * Seat availability for one time window. The map renders from this, never from
 * a layout matrix, so Seat.x/y stays the single source of seat position.
 */
async function availability({ floorId, zoneId, start, end, user }) {
  const { library } = await libraryContext();
  const startDate = toDate(start, 'start');
  const endDate = toDate(end, 'end');
  if (endDate <= startDate) throw new ApiError(400, 'End time must be after start time');
  if (minutesBetween(startDate, endDate) > 12 * 60) {
    throw new ApiError(400, 'Availability windows are limited to 12 hours');
  }

  let seats = await Seat.listByLibrary(library._id);
  if (floorId) seats = seats.filter((s) => s.floorId === floorId);
  if (zoneId) seats = seats.filter((s) => s.zoneId === zoneId);

  const startIso = startDate.toISOString();
  const endIso = endDate.toISOString();
  const ids = seats.map((s) => s._id);

  const overlapping = ids.length
    ? await Booking.collection.find({
        resourceId: { $in: ids },
        status: { $in: Booking.ACTIVE_STATUSES },
        start: { $lt: endIso },
        end: { $gt: startIso },
      })
    : [];
  const bySeat = new Map(overlapping.map((b) => [b.resourceId, b]));

  return {
    start: startIso,
    end: endIso,
    seats: seats.map((seat) => {
      const booking = bySeat.get(seat._id);
      let status = 'free';
      if (seat.isBlocked) status = 'blocked';
      else if (booking) {
        status =
          booking.userId === user?._id
            ? 'mine'
            : booking.status === 'checked_in'
              ? 'checked_in'
              : 'booked';
      }
      return {
        ...seat,
        status,
        // Never leak somebody else's booking id to an anonymous caller.
        bookingId: booking && booking.userId === user?._id ? booking._id : null,
      };
    }),
  };
}

async function listMine(userId, { status, limit = 50 } = {}) {
  const filter = { userId };
  if (status) filter.status = status;
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = await Booking.collection.find(filter, {
    sort: [{ start: -1 }],
    limit: safeLimit,
  });
  return decorateAll(rows);
}

async function adminList({
  status,
  floorId,
  zoneId,
  userId,
  from,
  to,
  search,
  page = 1,
  limit = 25,
} = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (floorId) filter.floorId = floorId;
  if (zoneId) filter.zoneId = zoneId;
  if (userId) filter.userId = userId;
  if (from) filter.end = { $gte: from };
  if (to) filter.start = { $lte: to };

  let rows = await Booking.collection.find(filter, { sort: [{ start: -1 }] });
  if (search) {
    const needle = search.toLowerCase();
    rows = rows.filter(
      (b) =>
        String(b.seatLabel || '').toLowerCase().includes(needle) ||
        String(b.userName || '').toLowerCase().includes(needle)
    );
  }

  const total = rows.length;
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const items = await decorateAll(rows.slice((safePage - 1) * safeLimit, safePage * safeLimit));

  return {
    items,
    meta: { total, page: safePage, limit: safeLimit, pages: Math.ceil(total / safeLimit) },
  };
}

module.exports = {
  DEFAULT_SETTINGS,
  libraryContext,
  resolveRules,
  createBooking,
  getBooking,
  cancelBooking,
  checkInBooking,
  extendBooking,
  availability,
  listMine,
  adminList,
  decorate,
};
