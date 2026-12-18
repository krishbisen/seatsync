const Library = require('../models/Library');
const Floor = require('../models/Floor');
const Zone = require('../models/Zone');
const Seat = require('../models/Seat');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const BookingSlot = require('../models/BookingSlot');
const AccessRequest = require('../models/AccessRequest');
const ApiError = require('../utils/ApiError');
const { withLock } = require('../db/jsonStore');
const {
  MINUTE,
  toDate,
  minutesBetween,
  bucketsFor,
  dayBounds,
  parseTimeToMinutes,
  minutesOfDayUtc,
} = require('../utils/time');
const strikeService = require('./strikeService');

const DEFAULT_SETTINGS = {
  maxHoursPerDay: 6,
  maxDurationMins: 240,
  minDurationMins: 30,
  graceMinutes: 15,
  strikeLimit: 3,
  suspensionHours: 24,
  strikeWindowDays: 30,
  openHours: { open: '08:00', close: '22:00' },
  examMode: { enabled: false, maxDurationMins: 60, maxHoursPerDay: 2 },
};

const ALL_ROLES = ['student', 'librarian', 'admin'];
const QUOTA_STATUSES = ['booked', 'checked_in', 'completed'];

function libraryContext() {
  const library = Library.primary();
  if (!library) throw new ApiError(500, 'Library is not configured');
  return { library, settings: { ...DEFAULT_SETTINGS, ...(library.settings || {}) } };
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
    graceMinutes: settings.graceMinutes,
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
    merged.minDurationMins = Math.min(merged.minDurationMins, 15);
  }
  return merged;
}

function resolveResource(resourceType, resourceId) {
  if (resourceType === 'room') {
    const room = Room.findById(resourceId);
    if (!room) throw new ApiError(404, 'Room not found');
    return {
      resource: room,
      zone: Zone.findById(room.zoneId),
      floor: Floor.findById(room.floorId),
      label: room.name,
      resourceType: 'room',
    };
  }

  const seat = Seat.findById(resourceId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  const zone = Zone.findById(seat.zoneId);
  if (!zone) throw new ApiError(409, 'This seat is not attached to a zone', 'BOOKING_CONFLICT');
  return {
    resource: seat,
    zone,
    floor: Floor.findById(seat.floorId),
    label: seat.label,
    resourceType: 'seat',
  };
}

function assertOpenHours(startDate, endDate, openHours) {
  const open = parseTimeToMinutes(openHours?.open || '00:00');
  const close = parseTimeToMinutes(openHours?.close || '23:59');
  if (open === null || close === null) return;

  if (startDate.toISOString().slice(0, 10) !== endDate.toISOString().slice(0, 10)) {
    throw new ApiError(400, 'A booking must start and end on the same day');
  }
  const startMins = minutesOfDayUtc(startDate);
  const endMins = minutesOfDayUtc(endDate);
  if (startMins < open) {
    throw new ApiError(400, `This zone opens at ${openHours.open}`);
  }
  if (endMins > close || endMins === 0) {
    throw new ApiError(400, `This zone closes at ${openHours.close}`);
  }
}

function bookedMinutesOnDay(userId, dayStart, dayEnd, excludeBookingId) {
  const rows = Booking.collection.find(
    (b) =>
      b.userId === userId &&
      b._id !== excludeBookingId &&
      QUOTA_STATUSES.includes(b.status) &&
      new Date(b.start) < dayEnd &&
      new Date(b.end) > dayStart
  );
  return rows.reduce((total, b) => {
    const from = Math.max(new Date(b.start).getTime(), dayStart.getTime());
    const to = Math.min(new Date(b.end).getTime(), dayEnd.getTime());
    return total + Math.max(0, Math.round((to - from) / MINUTE));
  }, 0);
}

function decorate(booking) {
  if (!booking) return null;
  const seat = booking.resourceType === 'seat' ? Seat.findById(booking.resourceId) : null;
  const zone = Zone.findById(booking.zoneId);
  const floor = Floor.findById(booking.floorId);
  return {
    ...booking,
    seatLabel: seat?.label || booking.seatLabel || null,
    seatFeatures: seat?.features || [],
    zoneName: zone?.name || null,
    zoneColor: zone?.color || null,
    floorName: floor?.name || null,
  };
}

/**
 * Shared window validation for create and extend.
 * Returns parsed dates and the duration in minutes.
 */
function validateWindow({ start, end, rules, now, requireFuture }) {
  const startDate = toDate(start, 'start');
  const endDate = toDate(end, 'end');

  if (endDate <= startDate) throw new ApiError(400, 'End time must be after start time');
  if (requireFuture && startDate.getTime() < now.getTime() - 5 * MINUTE) {
    throw new ApiError(400, 'Start time is in the past');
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
  assertOpenHours(startDate, endDate, rules.openHours);
  return { startDate, endDate, durationMins };
}

async function createBooking({
  user,
  resourceType = 'seat',
  resourceId,
  start,
  end,
  tzOffset = 0,
  attendees = [],
  now = new Date(),
}) {
  const { library, settings } = libraryContext();
  const { resource, zone, floor, label, resourceType: type } = resolveResource(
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

  if (rules.requiresApproval && !AccessRequest.findApprovedFor(user._id, zone._id)) {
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
  });

  const { start: dayStart, end: dayEnd } = dayBounds(startDate, Number(tzOffset) || 0);
  const used = bookedMinutesOnDay(user._id, dayStart, dayEnd, null);
  if (used + durationMins > rules.maxHoursPerDay * 60) {
    throw new ApiError(
      429,
      `Daily limit of ${rules.maxHoursPerDay}h reached (you have ${Math.round(
        used / 60
      )}h booked that day)`,
      'RATE_LIMITED'
    );
  }

  const startIso = startDate.toISOString();
  const endIso = endDate.toISOString();

  const seatClash = Booking.findOverlaps(resource._id, startIso, endIso);
  if (seatClash.length) {
    throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
  }
  const userClash = Booking.findUserOverlaps(user._id, type, startIso, endIso);
  if (userClash.length) {
    throw new ApiError(
      409,
      'You already hold an overlapping booking of this type',
      'BOOKING_CONFLICT'
    );
  }

  const booking = await withLock(async () => {
    // Re-check inside the critical section: the friendly checks above raced.
    const buckets = bucketsFor(startDate, endDate);
    if (Booking.findOverlaps(resource._id, startIso, endIso).length) {
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }
    if (BookingSlot.findClash(resource._id, buckets)) {
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }

    const created = Booking.create({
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
      BookingSlot.insertMany(
        buckets.map((bucketStart) => ({
          resourceId: resource._id,
          resourceType: type,
          bucketStart,
          bookingId: created._id,
        }))
      );
    } catch (err) {
      Booking.update(created._id, { status: 'cancelled', cancelledAt: new Date().toISOString() });
      BookingSlot.removeByBooking(created._id);
      throw new ApiError(409, `${label} is already booked for this slot`, 'BOOKING_CONFLICT');
    }

    return created;
  });

  return decorate(booking);
}

function getBooking(bookingId, actor) {
  const booking = Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');
  const isStaff = ['librarian', 'admin'].includes(actor.role);
  if (booking.userId !== actor._id && !isStaff) {
    throw new ApiError(403, 'You can only view your own bookings', 'FORBIDDEN');
  }
  return decorate(booking);
}

function cancelBooking({ bookingId, actor, reason = '', now = new Date() }) {
  const booking = Booking.findById(bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');

  const isStaff = ['librarian', 'admin'].includes(actor.role);
  if (booking.userId !== actor._id && !isStaff) {
    throw new ApiError(403, 'You can only cancel your own bookings', 'FORBIDDEN');
  }
  if (!Booking.ACTIVE_STATUSES.includes(booking.status)) {
    throw new ApiError(409, `This booking is already ${booking.status}`, 'BOOKING_CONFLICT');
  }

  const updated = Booking.update(bookingId, {
    status: 'cancelled',
    cancelledAt: now.toISOString(),
    cancelledBy: actor._id,
    cancelReason: reason || null,
  });
  BookingSlot.removeByBooking(bookingId);
  return decorate(updated);
}

function checkInBooking({ bookingId, user, now = new Date() }) {
  const booking = Booking.findById(bookingId);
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
  if (now < new Date(booking.start)) {
    throw new ApiError(400, `Check-in opens at ${booking.start}`);
  }
  if (now >= new Date(booking.end)) {
    throw new ApiError(409, 'This booking has already ended', 'BOOKING_CONFLICT');
  }

  const updated = Booking.update(bookingId, {
    status: 'checked_in',
    checkedInAt: now.toISOString(),
  });
  return decorate(updated);
}

async function extendBooking({ bookingId, user, newEnd, tzOffset = 0, now = new Date() }) {
  const booking = Booking.findById(bookingId);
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

  const { settings } = libraryContext();
  const { zone, label } = resolveResource(booking.resourceType, booking.resourceId);
  const rules = resolveRules(settings, zone);
  strikeService.assertNotSuspended(user, now);

  const { endDate, durationMins } = validateWindow({
    start: booking.start,
    end: newEnd,
    rules,
    now,
    requireFuture: false,
  });
  if (durationMins <= booking.durationMins) {
    throw new ApiError(400, 'The new end time must be later than the current one');
  }

  const { start: dayStart, end: dayEnd } = dayBounds(booking.start, Number(tzOffset) || 0);
  const used = bookedMinutesOnDay(booking.userId, dayStart, dayEnd, booking._id);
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
    if (Booking.findOverlaps(booking.resourceId, booking.start, endIso, booking._id).length) {
      throw new ApiError(409, `${label} is already booked for that extension`, 'BOOKING_CONFLICT');
    }
    if (BookingSlot.findClash(booking.resourceId, newBuckets, booking._id)) {
      throw new ApiError(409, `${label} is already booked for that extension`, 'BOOKING_CONFLICT');
    }

    BookingSlot.removeByBooking(booking._id);
    try {
      BookingSlot.insertMany(
        newBuckets.map((bucketStart) => ({
          resourceId: booking.resourceId,
          resourceType: booking.resourceType,
          bucketStart,
          bookingId: booking._id,
        }))
      );
    } catch (err) {
      BookingSlot.insertMany(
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
function availability({ floorId, zoneId, start, end, user }) {
  const { library } = libraryContext();
  const startDate = toDate(start, 'start');
  const endDate = toDate(end, 'end');
  if (endDate <= startDate) throw new ApiError(400, 'End time must be after start time');
  if (minutesBetween(startDate, endDate) > 12 * 60) {
    throw new ApiError(400, 'Availability windows are limited to 12 hours');
  }

  let seats = Seat.listByLibrary(library._id);
  if (floorId) seats = seats.filter((s) => s.floorId === floorId);
  if (zoneId) seats = seats.filter((s) => s.zoneId === zoneId);

  const ids = new Set(seats.map((s) => s._id));
  const startIso = startDate.toISOString();
  const endIso = endDate.toISOString();

  const overlapping = Booking.collection.find(
    (b) =>
      ids.has(b.resourceId) &&
      Booking.ACTIVE_STATUSES.includes(b.status) &&
      b.start < endIso &&
      b.end > startIso
  );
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
      return { ...seat, status, bookingId: booking?._id || null };
    }),
  };
}

function listMine(userId, { status, limit = 50 } = {}) {
  let rows = Booking.listByUser(userId);
  if (status) rows = rows.filter((b) => b.status === status);
  return rows.slice(0, limit).map(decorate);
}

function adminList({ status, floorId, zoneId, userId, from, to, search, page = 1, limit = 25 } = {}) {
  let rows = Booking.listAll();
  if (status) rows = rows.filter((b) => b.status === status);
  if (floorId) rows = rows.filter((b) => b.floorId === floorId);
  if (zoneId) rows = rows.filter((b) => b.zoneId === zoneId);
  if (userId) rows = rows.filter((b) => b.userId === userId);
  if (from) rows = rows.filter((b) => b.end >= from);
  if (to) rows = rows.filter((b) => b.start <= to);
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
  const items = rows.slice((safePage - 1) * safeLimit, safePage * safeLimit).map(decorate);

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
