const pad = (value) => String(value).padStart(2, '0');

export const TIMEZONE_OFFSET = new Date().getTimezoneOffset();

/** ISO -> "HH:MM" in the viewer's local time. */
export function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return `${formatDate(iso)} · ${formatTime(iso)}`;
}

export function formatFullDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function formatTimeRange(start, end) {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function durationLabel(mins) {
  if (!mins && mins !== 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function toLocalDateInput(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Build a local Date from "YYYY-MM-DD" + "HH:MM". */
export function localDateTime(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/** Round a Date up to the next quarter hour. */
export function roundUpToQuarter(date) {
  const d = new Date(date);
  d.setSeconds(0, 0);
  const minutes = d.getMinutes();
  const remainder = minutes % 15;
  if (remainder) d.setMinutes(minutes + (15 - remainder));
  return d;
}

/** Members must reserve a seat at least this long before the session starts. */
export const BOOKING_LEAD_MINUTES = 60;
/** Minimum length of one library session. */
export const MIN_SESSION_MINUTES = 60;
/** Reporting time is tolerated this many minutes either side of the start. */
export const CHECK_IN_WINDOW_MINUTES = 10;

/** First instant a booking may start: now + lead time, rounded up. */
export function nextBookableStart() {
  return roundUpToQuarter(new Date(Date.now() + BOOKING_LEAD_MINUTES * 60000));
}

/** Default booking window: an hour from now, for one hour. */
export function defaultBookingWindow() {
  const start = nextBookableStart();
  const end = new Date(start.getTime() + MIN_SESSION_MINUTES * 60000);
  return {
    date: toLocalDateInput(start),
    startTime: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    endTime: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
  };
}

export function addMinutesToTime(timeStr, mins) {
  const [h, m] = timeStr.split(':').map(Number);
  const total = h * 60 + m + mins;
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
}

export function minutesBetweenTimes(startTime, endTime) {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

export function buildTimeOptions(open = '07:00', close = '23:00') {
  const [oh, om] = open.split(':').map(Number);
  const [ch, cm] = close.split(':').map(Number);
  const options = [];
  for (let t = oh * 60 + om; t <= ch * 60 + cm; t += 15) {
    options.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  }
  return options;
}

export const STATUS_META = {
  booked: { label: 'Booked', tone: 'bg-amber-400/15 text-amber-300 border-amber-400/30' },
  checked_in: { label: 'Checked in', tone: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30' },
  completed: { label: 'Completed', tone: 'bg-slate-400/15 text-slate-300 border-slate-400/30' },
  cancelled: { label: 'Cancelled', tone: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
  no_show: { label: 'No-show', tone: 'bg-rose-400/15 text-rose-300 border-rose-400/30' },
};

export const SEAT_STATUS_META = {
  free: { label: 'Free', tile: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:border-emerald-300' },
  booked: { label: 'Booked', tile: 'bg-rose-500/15 border-rose-400/40 text-rose-200 cursor-not-allowed' },
  checked_in: { label: 'In use', tile: 'bg-sky-500/20 border-sky-400/50 text-sky-200 cursor-not-allowed' },
  mine: { label: 'Yours', tile: 'bg-violet-500/20 border-violet-400/50 text-violet-200' },
  blocked: { label: 'Blocked', tile: 'bg-slate-700/40 border-slate-600/50 text-slate-500 cursor-not-allowed' },
  selected: { label: 'Selected', tile: 'bg-amber-400/25 border-amber-300 text-amber-100' },
};
