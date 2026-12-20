import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Loader from '../../components/common/Loader';
import StatCard from '../../components/common/StatCard';
import { durationLabel } from '../../utils/datetime';

const TOOLTIP_STYLE = {
  background: '#0b1222',
  border: '1px solid #1e293b',
  borderRadius: 12,
  color: '#e2e8f0',
};

export default function Reports() {
  const toast = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.admin
      .reports()
      .then(setData)
      .catch((err) => toast.error(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!data) return <Loader label="Building reports…" rows={4} />;

  const totalBookings = data.daily.reduce((sum, day) => sum + day.booked + day.completed, 0);
  const totalNoShows = data.daily.reduce((sum, day) => sum + day.noShows, 0);
  const noShowRate = totalBookings ? Math.round((totalNoShows / totalBookings) * 100) : 0;
  const peak = [...data.hourly].sort((a, b) => b.count - a.count)[0];

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Reports</h1>
        <p className="mt-1 text-sm text-slate-400">
          Last 7 days. Utilization is booked minutes divided by seats × open hours.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Bookings · 7d" value={totalBookings} hint="Booked + completed" />
        <StatCard
          label="No-show rate"
          value={`${noShowRate}%`}
          hint={`${totalNoShows} no-shows`}
          accent="text-rose-300"
        />
        <StatCard
          label="Average duration"
          value={durationLabel(data.averageDurationMins)}
          hint="Across all bookings"
          accent="text-violet-300"
        />
        <StatCard
          label="Peak hour"
          value={peak ? `${String(peak.hour).padStart(2, '0')}:00` : '—'}
          hint={`${peak?.count ?? 0} bookings`}
          accent="text-amber-300"
        />
      </section>

      <section className="card card-pad">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Bookings per day
        </h2>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickFormatter={(value) => value.slice(5)}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="completed" stackId="a" name="Completed" fill="#38bdf8" />
              <Bar dataKey="booked" stackId="a" name="Active" fill="#34d399" />
              <Bar dataKey="cancelled" stackId="a" name="Cancelled" fill="#64748b" />
              <Bar
                dataKey="noShows"
                stackId="a"
                name="No-shows"
                fill="#fb7185"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="card card-pad">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Bookings by start hour
          </h2>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.hourly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Bar dataKey="count" name="Bookings" fill="#a78bfa" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card card-pad">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Utilization by zone
          </h2>
          <div className="mt-4 h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.zoneUtilization}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
                <Bar dataKey="utilizationPct" name="Utilization %" radius={[4, 4, 0, 0]}>
                  {data.zoneUtilization.map((zone) => (
                    <Cell key={zone.zoneId} fill={zone.color || '#38bdf8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="card overflow-x-auto">
        <div className="px-5 pt-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Zone breakdown
          </h2>
        </div>
        <table className="table-base mt-3">
          <thead>
            <tr>
              <th>Zone</th>
              <th>Seats</th>
              <th>Bookings</th>
              <th>Hours booked</th>
              <th>Utilization</th>
            </tr>
          </thead>
          <tbody>
            {data.zoneUtilization.map((zone) => (
              <tr key={zone.zoneId}>
                <td>
                  <span className="flex items-center gap-2 text-slate-200">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: zone.color }}
                    />
                    {zone.name}
                  </span>
                </td>
                <td className="text-slate-400">{zone.seats}</td>
                <td className="text-slate-400">{zone.bookings}</td>
                <td className="text-slate-400">{zone.hours}h</td>
                <td className="text-slate-300">{zone.utilizationPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
