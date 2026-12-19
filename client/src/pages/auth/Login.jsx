import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const TABS = [
  { key: 'member', label: 'Member', hint: 'Students and library members' },
  { key: 'staff', label: 'Librarian', hint: 'Library staff and administrators' },
];

export default function Login() {
  const { login, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('member');
  const [form, setForm] = useState({ rollNo: '', className: '', email: '', password: '' });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const credentials =
        mode === 'staff'
          ? { email: form.email.trim(), password: form.password }
          : {
              rollNo: form.rollNo.trim(),
              className: form.className.trim(),
              password: form.password,
            };
      const user = await login(credentials);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      const target =
        location.state?.from || (['librarian', 'admin'].includes(user.role) ? '/admin' : '/');
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const activeTab = TABS.find((tab) => tab.key === mode);

  return (
    <div className="native-safe-top native-safe-bottom mx-auto grid min-h-screen max-w-6xl items-center gap-8 px-4 py-10 lg:grid-cols-2 lg:px-6">
      <section className="hidden lg:block">
        <span className="chip border-sky-400/30 bg-sky-500/10 text-sky-300">
          Library seat reservations
        </span>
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
            'Automatic release when nobody checks in',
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
            <p className="text-xs text-slate-500">{activeTab?.hint}</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setError(null);
              }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === tab.key
                  ? 'bg-sky-500 text-ink-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === 'staff' ? (
            <div>
              <label className="label" htmlFor="email">Staff email</label>
              <input
                id="email"
                type="email"
                className="input"
                autoComplete="email"
                required
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="librarian@college.edu"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="rollNo">Roll number</label>
                <input
                  id="rollNo"
                  className="input uppercase"
                  required
                  autoCapitalize="characters"
                  value={form.rollNo}
                  onChange={(event) => setForm({ ...form, rollNo: event.target.value })}
                  placeholder="CS21B001"
                />
              </div>
              <div>
                <label className="label" htmlFor="className">Class</label>
                <input
                  id="className"
                  className="input"
                  required
                  value={form.className}
                  onChange={(event) => setForm({ ...form, className: event.target.value })}
                  placeholder="B.Tech CSE 3A"
                />
              </div>
            </>
          )}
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
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : mode === 'staff' ? 'Sign in as librarian' : 'Sign in'}
          </button>
        </form>

        <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm text-slate-400">
          {mode === 'staff' ? (
            <p>
              Need a staff account?{' '}
              <Link
                to="/register?role=librarian"
                className="font-semibold text-sky-400 hover:text-sky-300"
              >
                Create one with the librarian invite code
              </Link>
              .
            </p>
          ) : (
            <p>
              New member?{' '}
              <Link to="/register" className="font-semibold text-sky-400 hover:text-sky-300">
                Create an account
              </Link>
            </p>
          )}
          <p className="text-xs text-slate-500">
            Accounts are created by your library. Contact the front desk if you cannot sign in.
          </p>
        </div>
      </section>
    </div>
  );
}
