const Library = require('../models/Library');
const Zone = require('../models/Zone');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const User = require('../models/User');
const env = require('../config/env');
const {
  MINUTE,
  minutesBetween,
  parseTimeToMinutes,
  dayBoundsInZone,
  minutesOfDayInZone,
} = require('../utils/time');

const DAY_MS = 24 * 60 * 60 * 1000;

function libraryZone(library) {
  return library.timezone || env.defaultTimezone;
}

function openMinutes(library) {
  const open = parseTimeToMinutes(library.openHours?.open || '08:00') ?? 480;
  const close = parseTimeToMinutes(library.openHours?.close || '22:00') ?? 1320;
  return Math.max(60, close - open);
}

function bookingsInWindow(bookings, start, end) {
  return bookings.filter((b) => new Date(b.start) < end && new Date(b.end) > start);
}

function occupiedMinutes(bookings, start, end) {
  return bookings.reduce((total, b) => {
    const from = Math.max(new Date(b.start).getTime(), start.getTime());
    const to = Math.min(new Date(b.end).getTime(), end.getTime());
    return total + Math.max(0, Math.round((to - from) / MINUTE));
  }, 0);
}

async function loadLibraryData() {
  const library = await Library.primary();
  if (!library) return null;
  const [seats, zones, bookings] = await Promise.all([
    Seat.listByLibrary(library._id),
    Zone.listByLibrary(library._id),
    Booking.listAll(),
  ]);
  return { library, seats, zones, bookings };
}

async function overview(now = new Date()) {
  const data = await loadLibraryData();
  if (!data) return null;
  const { library, seats, zones, bookings } = data;
  const timeZone = libraryZone(library);

  const [members, suspendedMembers] = await Promise.all([
    User.count(),
    User.count({ suspendedUntil: { $gt: now.toISOString() } }),
  ]);

  const active = bookings.filter(
    (b) =>
      Booking.ACTIVE_STATUSES.includes(b.status) &&
      new Date(b.start) <= now &&
      new Date(b.end) > now
  );

  const todayStart = dayBoundsInZone(now, timeZone).start;
  const todayEnd = dayBoundsInZone(now, timeZone).end;
  const todays = bookingsInWindow(bookings, todayStart, todayEnd);
  const todayCreated = bookings.filter((b) => new Date(b.createdAt) >= todayStart);

  const last7 = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(todayStart.getTime() - i * DAY_MS);
    const { start, end } = dayBoundsInZone(day, timeZone);
    const rows = bookingsInWindow(bookings, start, end).filter((b) =>
      ['booked', 'checked_in', 'completed', 'no_show'].includes(b.status)
    );
    const capacity = Math.max(1, seats.length * openMinutes(library));
    last7.push({
      date: start.toISOString().slice(0, 10),
      bookings: rows.length,
      noShows: rows.filter((b) => b.status === 'no_show').length,
      utilizationPct: Math.min(
        100,
        Math.round((occupiedMinutes(rows, start, end) / capacity) * 100)
      ),
    });
  }

  const topZones = zones
    .map((zone) => {
      const zoneSeats = seats.filter((s) => s.zoneId === zone._id);
      const zoneBookings = bookings.filter(
        (b) => b.zoneId === zone._id && new Date(b.start) >= new Date(todayStart.getTime() - 6 * DAY_MS)
      );
      return {
        zoneId: zone._id,
        name: zone.name,
        color: zone.color,
        seats: zoneSeats.length,
        bookings: zoneBookings.length,
      };
    })
    .sort((a, b) => b.bookings - a.bookings);

  return {
    library: { name: library.name, examMode: Boolean(library.settings?.examMode?.enabled) },
    totals: {
      seats: seats.length,
      blockedSeats: seats.filter((s) => s.isBlocked).length,
      zones: zones.length,
      members,
      activeBookings: active.length,
      occupancyPct: seats.length ? Math.round((active.length / seats.length) * 100) : 0,
      bookingsToday: todays.length,
      newBookingsToday: todayCreated.length,
      noShowsToday: bookings.filter(
        (b) => b.status === 'no_show' && new Date(b.updatedAt) >= todayStart
      ).length,
      suspendedMembers,
    },
    utilization7d: last7,
    topZones,
  };
}
async function reports(now = new Date()) {
  const data = await loadLibraryData();
  if (!data) return null;
  const { library, seats, zones, bookings } = data;
  const timeZone = libraryZone(library);
  const todayStart = dayBoundsInZone(now, timeZone).start;

  const daily = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(todayStart.getTime() - i * DAY_MS);
    const { start, end } = dayBoundsInZone(day, timeZone);
    const rows = bookingsInWindow(bookings, start, end);
    daily.push({
      date: start.toISOString().slice(0, 10),
      booked: rows.filter((b) => ['booked', 'checked_in'].includes(b.status)).length,
      completed: rows.filter((b) => b.status === 'completed').length,
      cancelled: rows.filter((b) => b.status === 'cancelled').length,
      noShows: rows.filter((b) => b.status === 'no_show').length,
    });
  }

  const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, count: 0 }));
  const weekAgo = dayBoundsInZone(new Date(todayStart.getTime() - 6 * DAY_MS), timeZone).start;
  bookings
    .filter((b) => new Date(b.start) >= weekAgo)
    .forEach((b) => {
      hourly[Math.floor(minutesOfDayInZone(new Date(b.start), timeZone) / 60)].count += 1;
    });

  const zoneUtilization = zones.map((zone) => {
    const zoneSeats = seats.filter((s) => s.zoneId === zone._id);
    const rows = bookings.filter((b) => b.zoneId === zone._id && new Date(b.start) >= weekAgo);
    const capacity = Math.max(1, zoneSeats.length * openMinutes(library) * 7);
    return {
      zoneId: zone._id,
      name: zone.name,
      color: zone.color,
      seats: zoneSeats.length,
      bookings: rows.length,
      hours: Math.round((occupiedMinutes(rows, weekAgo, now) / 60) * 10) / 10,
      utilizationPct: Math.min(
        100,
        Math.round((occupiedMinutes(rows, weekAgo, now) / capacity) * 100)
      ),
    };
  });

  return {
    daily,
    hourly: hourly.filter((h) => h.hour >= 6 && h.hour <= 23),
    zoneUtilization,
    averageDurationMins: bookings.length
      ? Math.round(
          bookings.reduce((sum, b) => sum + (minutesBetween(b.start, b.end) || 0), 0) /
            bookings.length
        )
      : 0,
  };
}

module.exports = { overview, reports };
