import { useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { formatTime, durationLabel, SEAT_STATUS_META, TIMEZONE_OFFSET } from '../../utils/datetime';

export default function BookingModal({ seat, startIso, endIso, onClose, onBooked }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const duration = Math.round((new Date(endIso) - new Date(startIso)) / 60000);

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

  const meta = SEAT_STATUS_META[seat.status] || SEAT_STATUS_META.free;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink-950/70 p-4 backdrop-blur-sm">
      <div className="card w-full max-w-md card-pad">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">Confirm booking</p>
            <h3 className="mt-1 text-2xl font-bold text-white">Seat {seat.label}</h3>
            <p className="text-sm text-slate-400">{seat.zoneName || 'Library seat'}</p>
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
            <dt className="text-[11px] uppercase tracking-wider text-slate-500">Status</dt>
            <dd className="mt-0.5"><span className={`chip ${meta.tile}`}>{meta.label}</span></dd>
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
          Check in within the grace period after the start time, otherwise the seat is released and
          a no-show strike is recorded.
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={book} className="btn-primary" disabled={busy}>
            {busy ? 'Booking…' : 'Book this seat'}
          </button>
        </div>
      </div>
    </div>
  );
}
