const env = require('../config/env');

const MINUTE = 60 * 1000;
const BUCKET = env.bucketMinutes * MINUTE;

/** Parse an ISO string or Date into a Date, throwing a 400-friendly error. */
function toDate(value, field = 'date') {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    const err = new Error(`Invalid ${field}`);
    err.status = 400;
    throw err;
  }
  return date;
}

function minutesBetween(start, end) {
  return Math.round((toDate(end).getTime() - toDate(start).getTime()) / MINUTE);
}

function floorToBucket(date) {
  return new Date(Math.floor(toDate(date).getTime() / BUCKET) * BUCKET);
}

/**
 * Expand a booking range into 15-minute bucket starts.
 * 10:00-11:00 -> [10:00, 10:15, 10:30, 10:45]
 */
function bucketsFor(start, end) {
  const from = floorToBucket(start).getTime();
  const to = toDate(end).getTime();
  const buckets = [];
  for (let t = from; t < to; t += BUCKET) buckets.push(new Date(t).toISOString());
  return buckets;
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return toDate(aStart) < toDate(bEnd) && toDate(aEnd) > toDate(bStart);
}

/** Local-day window for a UTC instant, given a JS getTimezoneOffset() value. */
function dayBounds(date, timezoneOffsetMins = 0) {
  const offsetMs = timezoneOffsetMins * MINUTE;
  const localMs = toDate(date).getTime() - offsetMs;
  const startLocal = Math.floor(localMs / 86400000) * 86400000;
  return {
    start: new Date(startLocal + offsetMs),
    end: new Date(startLocal + offsetMs + 86400000),
  };
}

/** "09:00" -> 540 minutes from midnight. */
function parseTimeToMinutes(value) {
  if (!/^\d{2}:\d{2}$/.test(String(value))) return null;
  const [h, m] = String(value).split(':').map(Number);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/** Minutes from midnight in UTC — open hours are interpreted in server/library time. */
function minutesOfDayUtc(date) {
  const d = toDate(date);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function addMinutes(date, mins) {
  return new Date(toDate(date).getTime() + mins * MINUTE);
}

function zonedParts(date, timeZone = env.defaultTimezone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = {};
  for (const part of formatter.formatToParts(toDate(date))) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second || 0),
  };
}

/**
 * Convert a wall-clock time in `timeZone` to a UTC instant.
 * Used so "09:00" means 09:00 in the library, not 09:00 UTC.
 */
function zonedTimeToUtc(
  { year, month, day, hour = 0, minute = 0, second = 0 },
  timeZone = env.defaultTimezone
) {
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let timestamp = target;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedParts(new Date(timestamp), timeZone);
    const wall = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    const offset = wall - timestamp;
    const next = target - offset;
    if (next === timestamp) break;
    timestamp = next;
  }
  return new Date(timestamp);
}

function minutesOfDayInZone(date, timeZone = env.defaultTimezone) {
  const parts = zonedParts(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

function dayKeyInZone(date, timeZone = env.defaultTimezone) {
  const parts = zonedParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

/** [00:00, 24:00) of the library-local day that contains `date`. */
function dayBoundsInZone(date, timeZone = env.defaultTimezone) {
  const parts = zonedParts(date, timeZone);
  const start = zonedTimeToUtc(
    { year: parts.year, month: parts.month, day: parts.day, hour: 0, minute: 0 },
    timeZone
  );
  const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
  const end = zonedTimeToUtc(
    {
      year: nextDay.getUTCFullYear(),
      month: nextDay.getUTCMonth() + 1,
      day: nextDay.getUTCDate(),
      hour: 0,
      minute: 0,
    },
    timeZone
  );
  return { start, end };
}

/** Booking starts must sit on a 15-minute boundary with no stray seconds. */
function isQuarterAligned(date) {
  const d = toDate(date);
  return d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0 && d.getUTCMinutes() % 15 === 0;
}

function daysBetween(start, end) {
  return (toDate(end).getTime() - toDate(start).getTime()) / 86400000;
}

function startOfUtcDay(date) {
  const d = toDate(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function humanDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

module.exports = {
  MINUTE,
  BUCKET,
  toDate,
  minutesBetween,
  floorToBucket,
  bucketsFor,
  overlaps,
  dayBounds,
  parseTimeToMinutes,
  minutesOfDayUtc,
  minutesOfDayInZone,
  zonedParts,
  zonedTimeToUtc,
  dayKeyInZone,
  dayBoundsInZone,
  isQuarterAligned,
  daysBetween,
  addMinutes,
  startOfUtcDay,
  humanDuration,
};
