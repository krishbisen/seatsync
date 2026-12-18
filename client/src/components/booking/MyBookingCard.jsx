import { formatDate, formatTimeRange, durationLabel } from '../../utils/datetime';
import StatusPill from '../common/StatusPill';

export default function MyBookingCard({ booking, onCancel, onCheckIn, onExtend, busy }) {
  const isActive = ['booked', 'checked_in'].includes(booking.status);
  const canCheckIn =
    booking.status === 'booked' && new Date(booking.start) <= new Date() && new Date(booking.end) > new Date();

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
      )}
    </article>
  );
}
