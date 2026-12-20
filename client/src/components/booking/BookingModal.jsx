import { useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  CHECK_IN_WINDOW_MINUTES,
  formatTime,
  formatFullDate,
  durationLabel,
  TIMEZONE_OFFSET,
} from '../../utils/datetime';

export default function BookingModal({
  seat,
  startIso,
  endIso,
  checkInWindowMins = CHECK_IN_WINDOW_MINUTES,
  onClose,
  onBooked,
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const duration = Math.round((new Date(endIso) - new Date(startIso)) / 60000);
  const startMs = new Date(startIso).getTime();
  // Reporting time is tolerated either side of the start.
  const checkInFrom = new Date(startMs - checkInWindowMins * 60000);
  const checkInBy = new Date(startMs + checkInWindowMins * 60000);
  const alreadyMine = seat.status === 'mine';

  const book = async () => {
    setBusy(true);
    try {
      const booking = await api.bookings.create({
        resourceType: 'seat',
        resourceId: seat._id,
        start: startIso,
        end: endIso,
        tzOffset: TIMEZONE_OFFSET,
      });
      toast.success(`Seat ${seat.label} booked for ${formatTime(startIso)}–${formatTime(endIso)}`);
      onBooked?.(booking);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink-950/70 p-4 backdrop-blur-sm">
      <div className="card max-h-[90dvh] w-full max-w-md overflow-y-auto card-pad">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">Confirm booking</p>
            <h3 className="mt-1 text-2xl font-bold text-white">Seat {seat.label}</h3>
            <p className="text-sm text-slate-400">
              {seat.zoneName || 'Library seat'} · {formatFullDate(startIso)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost btn-sm" aria-label="Close">
            ✕
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Starts</dt>
            <dd className="mt-0.5 font-semibold text-white">{formatTime(startIso)}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Ends</dt>
            <dd className="mt-0.5 font-semibold text-white">{formatTime(endIso)}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Duration</dt>
            <dd className="mt-0.5 font-semibold text-white">{durationLabel(duration)}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Check-in window</dt>
            <dd className="mt-0.5 font-semibold text-amber-300">
              {formatTime(checkInFrom)} – {formatTime(checkInBy)}
            </dd>
          </div>
        </dl>

        {seat.features?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {seat.features.map((feature) => (
              <span key={feature} className="chip border-white/10 bg-white/5 text-slate-300">
                {feature}
              </span>
            ))}
          </div>
        )}

        <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-amber-200/90">
          Check in between <strong>{formatTime(checkInFrom)}</strong> and{' '}
          <strong>{formatTime(checkInBy)}</strong> — {checkInWindowMins} minutes either side of the
          start. Miss that window and the seat is released with a no-show strike. The seat frees up
          again at {formatTime(endIso)}.
        </p>

        {alreadyMine && (
          <p className="mt-3 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2 text-sm text-violet-200">
            You already hold this seat for this window. Manage it from My bookings.
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Close
          </button>
          <button
            type="button"
            onClick={book}
            className="btn-primary"
            disabled={busy || alreadyMine}
          >
            {busy ? 'Booking…' : alreadyMine ? 'Already yours' : 'Book this seat'}
          </button>
        </div>
      </div>
    </div>
  );
}
