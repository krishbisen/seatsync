import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center text-center">
      <p className="text-6xl font-black text-white/10">404</p>
      <h1 className="mt-2 text-2xl font-bold text-white">This seat does not exist</h1>
      <p className="mt-2 text-sm text-slate-400">
        The page you were looking for moved or never existed.
      </p>
      <Link to="/" className="btn-primary mt-6">Back to home</Link>
    </div>
  );
}
