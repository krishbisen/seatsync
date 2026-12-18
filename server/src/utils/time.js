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
  addMinutes,
  startOfUtcDay,
  humanDuration,
};
