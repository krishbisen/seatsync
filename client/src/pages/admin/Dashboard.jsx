import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api/client';
import StatCard from '../../components/common/StatCard';
import Loader from '../../components/common/Loader';
import StatusPill from '../../components/common/StatusPill';
import { formatDate, formatTimeRange } from '../../utils/datetime';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.admin.stats(), api.admin.bookings({ limit: 6 })])
      .then(([statsData, bookingsData]) => {
        if (!active) return;
        setStats(statsData);
        setRecent(bookingsData.data);
      })
      .catch((err) => active && setError(err.message));
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
        {error}
      </p>
    );
  }

  if (!stats) return <Loader label="Loading dashboard…" rows={4} />;

  const totals = stats.totals;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Librarian dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            {stats.library.name} · {totals.zones} zones · {totals.seats} seats
            {stats.library.examMode && ' · exam mode is on'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/map-editor" className="btn-ghost btn-sm">Map editor</Link>
          <Link to="/admin/reports" className="btn-primary btn-sm">Reports</Link>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Occupancy now"
          value={`${totals.occupancyPct}%`}
          hint={`${totals.activeBookings} active bookings`}
          accent="text-emerald-300"
        />
        <StatCard
          label="Bookings today"
          value={totals.bookingsToday}
          hint={`${totals.newBookingsToday} created today`}
          accent="text-sky-300"
        />
        <StatCard
          label="No-shows today"
          value={totals.noShowsToday}
          hint={`${totals.suspendedMembers} suspended members`}
          accent="text-rose-300"
        />
        <StatCard
          label="Members"
          value={totals.members}
          hint={`${totals.blockedSeats} seats blocked`}
          accent="text-violet-300"
        />
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card card-pad">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Utilisation · last 7 days
          </h2>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.utilization7d}>
                <defs>
                  <linearGradient id="util" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.55} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(value) => value.slice(5)}
                />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="%" domain={[0, 100]} />
                <Tooltip
                  contentStyle={{ background: '#0b1222', border: '1px solid #1e293b', borderRadius: 12 }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Area
                  type="monotone"
                  dataKey="utilizationPct"
                  stroke="#38bdf8"
                  fill="url(#util)"
                  name="Utilisation %"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card card-pad">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Busiest zones · 7 days
          </h2>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.topZones} layout="vertical" margin={{ left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                />
                <Tooltip
                  contentStyle={{ background: '#0b1222', border: '1px solid #1e293b', borderRadius: 12 }}
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                />
                <Bar dataKey="bookings" name="Bookings" radius={[0, 6, 6, 0]} fill="#a78bfa" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="flex items-center justify-between px-5 pt-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Latest bookings
          </h2>
          <Link to="/admin/bookings" className="text-xs font-semibold text-sky-400 hover:text-sky-300">
            All bookings
          </Link>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Member</th>
                <th>Seat</th>
                <th>When</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((booking) => (
                <tr key={booking._id}>
                  <td className="text-slate-300">{booking.userName}</td>
                  <td className="text-slate-300">{booking.seatLabel || '—'}</td>
                  <td className="text-slate-400">
                    {formatDate(booking.start)} · {formatTimeRange(booking.start, booking.end)}
                  </td>
                  <td><StatusPill status={booking.status} /></td>
                </tr>
              ))}
              {!recent.length && (
                <tr>
                  <td colSpan={4} className="px-5 py-6 text-center text-slate-500">
                    No bookings yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
