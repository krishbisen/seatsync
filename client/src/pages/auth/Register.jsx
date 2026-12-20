import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const TABS = [
  { key: 'member', label: 'Student' },
  { key: 'staff', label: 'Librarian' },
];

const COLLEGE_DOMAIN = import.meta.env.VITE_COLLEGE_EMAIL_DOMAIN || 'college.ac.in';

export default function Register() {
  const { register, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState(searchParams.get('role') === 'librarian' ? 'staff' : 'member');
  const [form, setForm] = useState({
    name: '',
    className: '',
    email: '',
    password: '',
    inviteCode: '',
  });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const email = form.email.trim().toLowerCase();
      const payload =
        mode === 'staff'
          ? { name: form.name, email, password: form.password, inviteCode: form.inviteCode }
          : {
              name: form.name,
              email,
              className: form.className.trim() || undefined,
              password: form.password,
            };
      const user = await register(payload);
      toast.success('Account created');
      navigate(user.role === 'student' ? '/' : '/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="native-safe-top native-safe-bottom mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="card card-pad">
        <h1 className="text-2xl font-bold text-white">Create your account</h1>
        <p className="mt-1 text-sm text-slate-400">
          Students register with their college email ({`rollno@${COLLEGE_DOMAIN}`}). Staff need the
          librarian invite code.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMode(tab.key);
                setError(null);
              }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                mode === tab.key ? 'bg-sky-500 text-ink-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="name">Full name</label>
            <input
              id="name"
              className="input"
              required
              minLength={2}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Aarav Sharma"
            />
          </div>

          {mode === 'staff' ? (
            <div>
              <label className="label" htmlFor="email">Staff email</label>
              <input
                id="email"
                type="email"
                className="input"
                required
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                placeholder="librarian@college.ac.in"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="label" htmlFor="email">College email</label>
                <input
                  id="email"
                  type="email"
                  className="input"
                  required
                  autoCapitalize="none"
                  spellCheck={false}
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  placeholder={`cs21b001@${COLLEGE_DOMAIN}`}
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Fixed format: roll number @{COLLEGE_DOMAIN}. This becomes your roll number.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="className">Class (optional)</label>
                <input
                  id="className"
                  className="input"
                  value={form.className}
                  onChange={(event) => setForm({ ...form, className: event.target.value })}
                  placeholder="B.Tech CSE 3A"
                />
              </div>
            </>
          )}

          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              required
              minLength={8}
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="At least 8 characters"
            />
          </div>

          {mode === 'staff' && (
            <div>
              <label className="label" htmlFor="invite">Librarian invite code</label>
              <input
                id="invite"
                className="input"
                required
                value={form.inviteCode}
                onChange={(event) => setForm({ ...form, inviteCode: event.target.value })}
                placeholder="Ask your library admin"
              />
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-sm text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-sky-400 hover:text-sky-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
