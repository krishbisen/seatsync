import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

/**
 * Librarian / admin sign-in. Kept on its own route so the student form stays a
 * simple three-field roster check.
 */
export default function StaffLogin() {
  const { login, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const user = await login({
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      if (!['librarian', 'admin'].includes(user.role)) {
        setError('This account is a student account. Use the student sign-in instead.');
        return;
      }
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="native-safe-top native-safe-bottom mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="card card-pad">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-lg font-black text-ink-950">
            L
          </span>
          <div>
            <h1 className="text-xl font-bold text-white">Librarian sign-in</h1>
            <p className="text-xs text-slate-500">Staff and administrators</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="email">Staff email</label>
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
              placeholder="librarian@seatsync.dev"
            />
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

          {error && (
            <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in as librarian'}
          </button>
        </form>

        <p className="mt-4 border-t border-white/10 pt-4 text-sm text-slate-400">
          Student?{' '}
          <Link to="/login" className="font-semibold text-sky-400 hover:text-sky-300">
            Use the student sign-in
          </Link>
        </p>
      </div>
    </div>
  );
}
