import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import StatusPill from '../../components/common/StatusPill';
import Loader from '../../components/common/Loader';
import { formatDate, formatTimeRange, durationLabel } from '../../utils/datetime';

const STATUSES = ['', 'booked', 'checked_in', 'completed', 'cancelled', 'no_show'];

export default function AdminBookings() {
  const toast = useToast();
  const [filters, setFilters] = useState({ status: '', search: '', page: 1 });
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.admin.bookings({ ...filters, limit: 12 });
      setRows(result.data);
      setMeta(result.meta);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const cancel = async (booking) => {
    setBusy(true);
    try {
      await api.admin.cancelBooking(booking._id, 'Cancelled by librarian');
      toast.success('Booking cancelled');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Bookings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every booking, newest first. Staff can cancel an active booking to free the seat.
          </p>
        </div>
        <span className="chip border-white/10 bg-white/5 text-slate-300">
          {meta?.total ?? 0} total
        </span>
      </header>

      <section className="card card-pad">
        <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]">
          <select
            className="input"
            value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value, page: 1 })}
            aria-label="Filter by status"
          >
            {STATUSES.map((status) => (
              <option key={status || 'all'} value={status}>
                {status ? status.replace('_', ' ') : 'All statuses'}
              </option>
            ))}
          </select>
          <input
            className="input"
            placeholder="Search seat or member"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value, page: 1 })}
          />
          <button type="button" className="btn-ghost" onClick={load} disabled={loading}>
            Refresh
          </button>
        </div>
      </section>

      {loading ? (
        <Loader label="Loading bookings…" rows={4} />
      ) : (
        <>
          {/* Phones: a stacked card per booking. Six table columns do not fit on a
             360px screen without becoming unreadable. */}
          <div className="space-y-3 md:hidden">
            {rows.map((booking) => (
              <article key={`m-${booking._id}`} className="card card-pad">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-100">{booking.userName}</p>
                    <p className="truncate text-xs text-slate-500">
                      {booking.seatLabel || 'Room'} · {booking.zoneName}
                    </p>
                  </div>
                  <StatusPill status={booking.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <dt className="text-slate-500">When</dt>
                    <dd className="text-slate-300">{formatDate(booking.start)}</dd>
                    <dd className="text-slate-400">{formatTimeRange(booking.start, booking.end)}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Duration</dt>
                    <dd className="text-slate-300">{durationLabel(booking.durationMins)}</dd>
                  </div>
                </dl>
                {['booked', 'checked_in'].includes(booking.status) && (
                  <button
                    type="button"
                    className="btn-danger btn-sm mt-3 w-full"
                    onClick={() => cancel(booking)}
                    disabled={busy}
                  >
                    Cancel booking
                  </button>
                )}
              </article>
            ))}
            {!rows.length && (
              <p className="card card-pad text-center text-sm text-slate-500">
                No bookings match these filters.
              </p>
            )}
          </div>

          <section className="card hidden overflow-x-auto md:block">
            <table className="table-base">
            <thead>
              <tr>
                <th>Member</th>
                <th>Resource</th>
                <th>When</th>
                <th>Duration</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((booking) => (
                <tr key={booking._id}>
                  <td>
                    <p className="font-medium text-slate-200">{booking.userName}</p>
                  </td>
                  <td className="text-slate-400">
                    {booking.seatLabel || 'Room'}
                    <span className="block text-xs text-slate-500">{booking.zoneName}</span>
                  </td>
                  <td className="text-slate-400">
                    {formatDate(booking.start)}
                    <span className="block text-xs text-slate-500">
                      {formatTimeRange(booking.start, booking.end)}
                    </span>
                  </td>
                  <td className="text-slate-400">{durationLabel(booking.durationMins)}</td>
                  <td><StatusPill status={booking.status} /></td>
                  <td>
                    {['booked', 'checked_in'].includes(booking.status) && (
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        onClick={() => cancel(booking)}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    No bookings match these filters.
                  </td>
                </tr>
              )}
            </tbody>
            </table>
          </section>
        </>
      )}

      {meta && meta.pages > 1 && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <span>
            Page {meta.page} of {meta.pages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={meta.page <= 1}
              onClick={() => setFilters({ ...filters, page: meta.page - 1 })}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={meta.page >= meta.pages}
              onClick={() => setFilters({ ...filters, page: meta.page + 1 })}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
