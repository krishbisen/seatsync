import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useBookings } from '../../hooks/useBookings';
import StatCard from '../../components/common/StatCard';
import MyBookingCard from '../../components/booking/MyBookingCard';
import { formatDate, formatTime, durationLabel, roundUpToQuarter } from '../../utils/datetime';

export default function Home() {
  const { user } = useAuth();
  const toast = useToast();
  const { bookings, loading, refresh } = useBookings();
  const [freeNow, setFreeNow] = useState(null);
  const [updates, setUpdates] = useState([]);

  const window = useMemo(() => {
    const start = roundUpToQuarter(new Date());
    return {
      start: start.toISOString(),
      end: new Date(start.getTime() + 60 * 60000).toISOString(),
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.floors
      .list()
      .then((floors) => {
        if (!floors[0]) return null;
        return api.seats.availability({
          floorId: floors[0]._id,
          start: window.start,
          end: window.end,
        });
      })
      .then((data) => {
        if (!active || !data) return;
        setFreeNow(data.seats.filter((seat) => seat.status === 'free').length);
      })
      .catch(() => active && setFreeNow(null));
    return () => {
      active = false;
    };
  }, [window]);

  useEffect(() => {
    let active = true;
    api.announcements
      .list()
      .then((rows) => active && setUpdates(rows))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const active = bookings.filter((b) => ['booked', 'checked_in'].includes(b.status));
  const upcoming = active
    .filter((b) => new Date(b.end) > new Date())
    .sort((a, b) => a.start.localeCompare(b.start));
  const next = upcoming[0];
  const todayKey = new Date().toDateString();
  const todays = bookings
    .filter(
      (booking) =>
        new Date(booking.start).toDateString() === todayKey &&
        ['booked', 'checked_in', 'completed'].includes(booking.status)
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  const todayMinutes = todays.reduce((sum, booking) => sum + (booking.durationMins || 0), 0);

  const quickCheckIn = async (booking) => {
    try {
      await api.bookings.checkIn(booking._id);
      toast.success('Checked in — have a productive session');
      refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <section className="card card-pad relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="chip border-sky-400/30 bg-sky-500/10 text-sky-300">
            {user?.role === 'student' ? 'Member' : 'Staff'} · {user?.memberId}
          </span>
          <h1 className="mt-4 text-3xl font-black text-white sm:text-4xl">
            Hey {user?.name?.split(' ')[0]}, find your seat.
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            The map shows live availability for the slot you choose. Book, check in, extend or
            cancel from one place.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/map" className="btn-primary">Open seat map</Link>
            <Link to="/bookings" className="btn-ghost">My bookings</Link>
            {['librarian', 'admin'].includes(user?.role) && (
              <Link to="/admin/map-editor" className="btn-ghost">Edit floor plan</Link>
            )}
          </div>
        </div>
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-48 w-48 rounded-full bg-violet-500/20 blur-3xl" />
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Free seats next hour"
          value={freeNow === null ? '—' : freeNow}
          hint="First floor · live availability"
          accent="text-emerald-300"
        />
        <StatCard
          label="My active bookings"
          value={loading ? '—' : active.length}
          hint="Booked or checked in"
          accent="text-sky-300"
        />
        <StatCard
          label="Next session"
          value={next ? formatTime(next.start) : '—'}
          hint={next ? `${next.seatLabel} · ${formatDate(next.start)}` : 'Nothing scheduled'}
          accent="text-violet-300"
        />
      </section>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Your day
          </h2>
          <span className="chip border-white/10 bg-white/5 text-slate-300">
            {durationLabel(todayMinutes)} booked today
          </span>
        </div>
        {todays.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">
            No sessions today. Pick a free seat on the map to plan your day.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-white/5">
            {todays.map((booking) => (
              <li key={booking._id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <p className="font-medium text-white">
                    {booking.seatLabel} · {booking.zoneName}
                  </p>
                  <p className="text-xs text-slate-500">{formatDate(booking.start)}</p>
                </div>
                <span className="text-slate-300">
                  {formatTime(booking.start)}–{formatTime(booking.end)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Upcoming</h2>
            <Link to="/bookings" className="text-xs font-semibold text-sky-400 hover:text-sky-300">
              View all
            </Link>
          </div>

          {upcoming.length === 0 && !loading && (
            <div className="card card-pad text-sm text-slate-400">
              No upcoming bookings yet. Pick a free seat on the map to get started.
            </div>
          )}

          {upcoming.slice(0, 3).map((booking) => (
            <MyBookingCard key={booking._id} booking={booking} onCheckIn={quickCheckIn} />
          ))}
        </div>

        <aside className="card card-pad">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              College updates
            </h2>
            <span className="chip border-white/10 bg-white/5 text-[10px] text-slate-400">
              by library staff
            </span>
          </div>

          {updates.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No updates yet. Librarians post daily notices here.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {updates.slice(0, 4).map((update) => (
                <li key={update._id} className="border-l-2 border-sky-400/40 pl-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-white">{update.title}</p>
                    {update.pinned && (
                      <span className="chip border-amber-400/30 bg-amber-500/10 text-[10px] text-amber-300">
                        pinned
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{update.body}</p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {update.authorName} · {formatDate(update.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>
    </div>
  );
}
