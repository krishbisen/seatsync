import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

// Students use their college email; staff may use any work email.
const COLLEGE_DOMAIN = import.meta.env.VITE_COLLEGE_EMAIL_DOMAIN || 'college.ac.in';

export default function Login() {
  const { login, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', inviteCode: '' });
  const [showInvite, setShowInvite] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const payload = {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      };
      const code = form.inviteCode.trim();
      if (code) payload.inviteCode = code;

      const user = await login(payload);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      const target =
        location.state?.from || (['librarian', 'admin'].includes(user.role) ? '/admin' : '/');
      navigate(target, { replace: true });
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
          Live seat visibility, time-boxed bookings and automatic release of no-shows. Librarians
          draw the floor plan; students book in a few taps.
        </p>
        <ul className="mt-8 space-y-3 text-sm text-slate-300">
          {[
            '15-minute bucket locking stops double bookings',
            'One sign-in for students and library staff',
            'Book at least an hour ahead, check in within 10 minutes',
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
            <p className="text-xs text-slate-500">One form for students, librarians and admins</p>
          </div>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder={`cs21b001@${COLLEGE_DOMAIN}`}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Students: your college email (rollno@{COLLEGE_DOMAIN}). Staff: the email your library
              issued.
            </p>
          </div>

          <div>
            <label className="label" htmlFor="password">Password</label>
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

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="label mb-0" htmlFor="inviteCode">
                Staff invite code <span className="text-slate-500">(optional)</span>
              </label>
              <button
                type="button"
                className="text-[11px] font-semibold text-sky-400 hover:text-sky-300"
                onClick={() => setShowInvite((value) => !value)}
              >
                {showInvite ? 'Hide' : 'I am staff'}
              </button>
            </div>

            {showInvite ? (
              <div className="relative mt-1">
                <input
                  id="inviteCode"
                  className="input pr-24"
                  autoComplete="off"
                  spellCheck={false}
                  value={form.inviteCode}
                  onChange={(event) => setForm({ ...form, inviteCode: event.target.value })}
                  placeholder="SEATSYNC-LIB"
                />
                {!form.inviteCode && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 select-none text-[10px] font-black uppercase tracking-[0.2em] text-white/15"
                  >
                    Staff only
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">
                Librarian joining for the first time? Tap <strong>I am staff</strong>, enter the
                invite code from your library, and your account is created on first sign-in.
              </p>
            )}

            {showInvite && (
              <p className="mt-1 text-[11px] text-slate-500">
                A valid code signs you in, and creates your librarian account the first time.
              </p>
            )}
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
            </Link>{' '}
            with your college email.
          </p>
          <p className="text-xs text-slate-500">
            No tabs to choose — the email decides whether you land on the student app or the
            librarian dashboard.
          </p>
        </div>
      </section>
    </div>
  );
}
