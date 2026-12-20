import {
  formatDate,
  formatTime,
  formatTimeRange,
  durationLabel,
  CHECK_IN_WINDOW_MINUTES,
} from '../../utils/datetime';
import StatusPill from '../common/StatusPill';

export default function MyBookingCard({ booking, onCancel, onCheckIn, onExtend, busy }) {
  const now = Date.now();
  const startMs = new Date(booking.start).getTime();
  const isActive = ['booked', 'checked_in'].includes(booking.status);
  // Reporting time is tolerated ±checkInWindowMins around the start.
  const opensAt = startMs - CHECK_IN_WINDOW_MINUTES * 60000;
  const closesAt = startMs + CHECK_IN_WINDOW_MINUTES * 60000;
  const canCheckIn = booking.status === 'booked' && now >= opensAt && now <= closesAt;
  const windowMissed = booking.status === 'booked' && now > closesAt;

  return (
    <article className="card card-pad">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold text-white">
              {booking.resourceType === 'seat' ? `Seat ${booking.seatLabel}` : 'Group room'}
            </h3>
            <StatusPill status={booking.status} />
          </div>
          <p className="mt-0.5 text-sm text-slate-400">
            {booking.zoneName} · {booking.floorName}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold text-white">{formatDate(booking.start)}</p>
          <p className="text-xs text-slate-400">
            {formatTimeRange(booking.start, booking.end)} · {durationLabel(booking.durationMins)}
          </p>
        </div>
      </div>

      {isActive && (
        <>
          {booking.status === 'booked' && (
            <p className={`mt-3 text-xs ${windowMissed ? 'text-rose-300' : 'text-slate-400'}`}>
              Check in between {formatTime(opensAt)} and {formatTime(closesAt)} (±
              {CHECK_IN_WINDOW_MINUTES} min of the start).
              {windowMissed ? ' The window has closed — this seat will be released.' : ''}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
          {canCheckIn && (
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={busy}
              onClick={() => onCheckIn?.(booking)}
            >
              Check in
            </button>
          )}
          {onExtend && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={busy}
              onClick={() => onExtend?.(booking)}
            >
              Extend 30 min
            </button>
          )}
          <button
            type="button"
            className="btn-danger btn-sm"
            disabled={busy}
            onClick={() => onCancel?.(booking)}
          >
            Cancel
          </button>
          </div>
        </>
      )}
    </article>
  );
}
