import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useBookings } from '../../hooks/useBookings';
import MyBookingCard from '../../components/booking/MyBookingCard';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import { TIMEZONE_OFFSET } from '../../utils/datetime';

const TABS = [
  { key: '', label: 'All' },
  { key: 'booked', label: 'Upcoming' },
  { key: 'checked_in', label: 'In use' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'no_show', label: 'No-shows' },
];

export default function MyBookings() {
  const [tab, setTab] = useState('');
  const [busy, setBusy] = useState(false);
  const { bookings, loading, error, refresh } = useBookings(tab || undefined);
  const toast = useToast();

  const run = async (action, successMessage) => {
    setBusy(true);
    try {
      await action();
      toast.success(successMessage);
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = (booking) => {
    if (!window.confirm(`Cancel your booking for ${booking.seatLabel}?`)) return undefined;
    return run(() => api.bookings.cancel(booking._id, 'Cancelled by member'), 'Booking cancelled');
  };

  const checkIn = (booking) =>
    run(() => api.bookings.checkIn(booking._id), 'Checked in — have a good session');

  const extend = (booking) => {
    const newEnd = new Date(new Date(booking.end).getTime() + 30 * 60000).toISOString();
    return run(
      () => api.bookings.extend(booking._id, newEnd, TIMEZONE_OFFSET),
      'Booking extended by 30 minutes'
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">My bookings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Extend, check in or cancel. Extensions obey the same zone rules as new bookings.
          </p>
        </div>
        <Link to="/map" className="btn-primary btn-sm">Book another seat</Link>
      </header>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`chip ${
              tab === item.key
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && <Loader label="Loading bookings…" rows={3} />}

      {!loading && error && (
        <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
          {error}
        </p>
      )}

      {!loading && !error && bookings.length === 0 && (
        <EmptyState
          title="No bookings in this view"
          hint="Switch tabs or book a free seat from the map."
          action={
            <Link to="/map" className="btn-primary btn-sm mt-2">Find a seat</Link>
          }
        />
      )}

      <div className="grid gap-4">
        {bookings.map((booking) => (
          <MyBookingCard
            key={booking._id}
            booking={booking}
            busy={busy}
            onCancel={cancel}
            onCheckIn={checkIn}
            onExtend={extend}
          />
        ))}
      </div>
    </div>
  );
}
