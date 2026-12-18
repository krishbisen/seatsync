import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'student@seatsync.dev', password: 'Student@123' },
  { label: 'Librarian', email: 'librarian@seatsync.dev', password: 'Librarian@123' },
];

export default function Login() {
  const { login, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      const target = location.state?.from || (['librarian', 'admin'].includes(user.role) ? '/admin' : '/');
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const fillDemo = (account) => {
    setForm({ email: account.email, password: account.password });
    setError(null);
  };

  return (
    <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-2 lg:px-6">
      <section className="hidden lg:block">
        <span className="chip border-sky-400/30 bg-sky-500/10 text-sky-300">Library seat reservations</span>
        <h1 className="mt-5 text-5xl font-black leading-tight text-white">
          Find a seat.
          <br />
          <span className="bg-gradient-to-r from-sky-400 to-violet-400 bg-clip-text text-transparent">
            Keep it fair.
          </span>
        </h1>
        <p className="mt-4 max-w-md text-slate-400">
          Live seat visibility, time-boxed bookings and automatic release of no-shows. Librarians
          draw the floor plan; students book in a few taps.
        </p>
        <ul className="mt-8 space-y-3 text-sm text-slate-300">
          {[
            '15-minute bucket locking stops double bookings',
            'Duration caps, daily limits and no-show strikes',
            'Configurable zones with their own rules',
            'Auto-release frees seats nobody showed up for',
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-0.5 text-emerald-400">✓</span>
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section className="card card-pad w-full max-w-md justify-self-center">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 text-lg font-black text-ink-950">
            S
          </span>
          <div>
            <h2 className="text-xl font-bold text-white">Sign in to SeatSync</h2>
            <p className="text-xs text-slate-500">Use a demo account or your own</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="you@library.dev"
            />
          </div>
          <div>
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete="current-password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Demo accounts
          </p>
          <div className="mt-2 flex gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => fillDemo(account)}
                className="btn-ghost btn-sm flex-1"
              >
                {account.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate-400">
            New here?{' '}
            <Link to="/register" className="font-semibold text-sky-400 hover:text-sky-300">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
