import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import StatusPill from '../../components/common/StatusPill';
import { formatDate } from '../../utils/datetime';

export default function Profile() {
  const { user, refresh } = useAuth();

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const strikes = user?.strikes || [];
  const suspended = user?.suspendedUntil && new Date(user.suspendedUntil) > new Date();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-white sm:text-3xl">Profile</h1>

      <section className="card card-pad">
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-sky-400 to-violet-500 text-2xl font-black text-ink-950">
            {user?.name?.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{user?.name}</h2>
            <p className="text-sm text-slate-400">{user?.email}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="chip border-white/10 bg-white/5 text-slate-300">{user?.role}</span>
              <span className="chip border-white/10 bg-white/5 text-slate-300">{user?.memberId}</span>
              {suspended && (
                <span className="chip border-rose-400/30 bg-rose-500/10 text-rose-300">
                  Suspended until {formatDate(user.suspendedUntil)}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="card card-pad">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Fair-use record</h2>
            <p className="text-xs text-slate-500">
              Strikes decay after the configured strike window. Three active strikes suspend
              booking rights.
            </p>
          </div>
          <span className="chip border-white/10 bg-white/5 text-slate-300">
            {user?.activeStrikes ?? strikes.length} active
          </span>
        </div>

        {strikes.length === 0 ? (
          <p className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-500/5 px-3 py-3 text-sm text-emerald-200">
            Clean record — no strikes.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {strikes.map((strike, index) => (
              <li
                key={`${strike.issuedAt}-${index}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium text-white">{strike.reason?.replace('_', ' ')}</p>
                  <p className="text-xs text-slate-500">{formatDate(strike.issuedAt)}</p>
                </div>
                <StatusPill status={strike.reason === 'no_show' ? 'no_show' : 'cancelled'} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap gap-2">
        <Link to="/bookings" className="btn-ghost">My bookings</Link>
        <Link to="/map" className="btn-primary">Find a seat</Link>
      </div>
    </div>
  );
}
