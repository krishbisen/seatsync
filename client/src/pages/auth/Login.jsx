import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function Login() {
  const { login, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ className: '', rollNo: '', name: '', pin: '' });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    if (!/^\d{4}$/.test(form.pin.trim())) {
      setError('Enter the 4-digit PIN the library gave you');
      return;
    }
    try {
      const user = await login({
        className: form.className.trim(),
        rollNo: form.rollNo.trim().toUpperCase(),
        name: form.name.trim(),
        pin: form.pin.trim(),
      });
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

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
          Live seat visibility, time-boxed bookings and automatic release of no-shows. Pick a seat,
          book an hour ahead, check in when you arrive.
        </p>
        <ul className="mt-8 space-y-3 text-sm text-slate-300">
          {[
            '15-minute bucket locking stops double bookings',
            'Sessions run for at least one hour',
            'Check in within 10 minutes of the start',
            'Seats are released automatically when nobody checks in',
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
            <p className="text-xs text-slate-500">Class, roll number, name and your PIN</p>
          </div>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-4">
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
            <label className="label" htmlFor="name">Full name</label>
            <input
              id="name"
              className="input"
              required
              autoComplete="name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Aarav Sharma"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Use the name on your college record — it must match for sign-in.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="pin">PIN</label>
            <input
              id="pin"
              className="input tracking-[0.5em]"
              required
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="one-time-code"
              value={form.pin}
              onChange={(event) =>
                setForm({ ...form, pin: event.target.value.replace(/\D/g, '').slice(0, 4) })
              }
              placeholder="••••"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              The 4-digit PIN issued by the library. Ask at the front desk if you do not have one.
            </p>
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

        <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm text-slate-400">
          <p>
            New student?{' '}
            <Link to="/register" className="font-semibold text-sky-400 hover:text-sky-300">
              Create an account
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            Sign in with your class, roll number, name and the PIN the library issued.
          </p>
          <p className="pt-1 text-center text-xs">
            <Link to="/staff" className="text-slate-400 hover:text-sky-300">
              Librarian / staff sign-in →
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}
