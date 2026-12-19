import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';

const studentLinks = [
  { to: '/', label: 'Home', end: true },
  { to: '/map', label: 'Seat map' },
  { to: '/bookings', label: 'My bookings' },
  { to: '/profile', label: 'Profile' },
];

const staffLinks = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/map-editor', label: 'Map editor' },
  { to: '/admin/zones', label: 'Zones' },
  { to: '/admin/bookings', label: 'Bookings' },
  { to: '/admin/approvals', label: 'Approvals' },
  { to: '/admin/updates', label: 'Updates' },
  { to: '/admin/members', label: 'Members' },
  { to: '/admin/reports', label: 'Reports' },
  { to: '/admin/settings', label: 'Settings' },
];

export default function Navbar() {
  const { user, isStaff, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const links = isStaff ? [...studentLinks.slice(0, 2), ...staffLinks] : studentLinks;

  const signOut = () => {
    logout();
    navigate('/login');
  };

  const linkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
    }`;

  return (
    <header className="native-safe-top sticky top-0 z-40 border-b border-white/10 bg-ink-950/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
        <NavLink to="/" className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 text-lg font-black text-ink-950">
            S
          </span>
          <span className="text-lg font-bold tracking-tight text-white">
            Seat<span className="text-sky-400">Sync</span>
          </span>
        </NavLink>

        <nav className="ml-4 hidden flex-1 items-center gap-1 lg:flex">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-white">{user?.name}</p>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">
              {user?.role} · {user?.memberId}
            </p>
          </div>
          <button type="button" onClick={signOut} className="btn-ghost btn-sm">
            Sign out
          </button>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="btn-ghost btn-sm lg:hidden"
            aria-label="Toggle navigation"
          >
            Menu
          </button>
        </div>
      </div>

      {open && (
        <nav className="grid gap-1 border-t border-white/10 px-4 pb-4 pt-2 lg:hidden">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={linkClass}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  );
}
