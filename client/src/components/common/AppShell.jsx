import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/datetime';

export default function AppShell() {
  const { user } = useAuth();
  const suspended = user?.suspendedUntil && new Date(user.suspendedUntil) > new Date();

  return (
    <div className="min-h-screen">
      <Navbar />
      {suspended && (
        <div className="border-b border-rose-400/30 bg-rose-500/10">
          <div className="mx-auto max-w-7xl px-4 py-3 text-sm text-rose-200 sm:px-6">
            <strong className="font-semibold">Your booking rights are suspended</strong> until{' '}
            {formatDate(user.suspendedUntil)} after repeated no-shows. You can still review and
            cancel existing bookings.
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-8 text-xs text-slate-600 sm:px-6">
        SeatSync · Library seat reservations
      </footer>
    </div>
  );
}
