import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function Register() {
  const { register, busy } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', rollNo: '', className: '' });
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const result = await register({
        name: form.name.trim(),
        rollNo: form.rollNo.trim().toUpperCase(),
        className: form.className.trim(),
      });
      toast.success(
        result.pin
          ? `Account created — your PIN is ${result.pin}. Keep it safe, you need it to sign in.`
          : 'Account created'
      );
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="native-safe-top native-safe-bottom mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <div className="card card-pad">
        <h1 className="text-2xl font-bold text-white">Create your account</h1>
        <p className="mt-1 text-sm text-slate-400">
          Use the class, roll number and name on your college record. You will sign in with the same
          three details.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="name">Full name</label>
            <input
              id="name"
              className="input"
              required
              minLength={2}
              autoComplete="name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Aarav Sharma"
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
