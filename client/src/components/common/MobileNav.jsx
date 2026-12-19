import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const STUDENT_LINKS = [
  { to: '/', label: 'Home', icon: '⌂', end: true },
  { to: '/map', label: 'Map', icon: '▦' },
  { to: '/bookings', label: 'Bookings', icon: '◷' },
  { to: '/profile', label: 'Profile', icon: '◍' },
];

const STAFF_LINKS = [
  { to: '/admin', label: 'Dashboard', icon: '◫', end: true },
  { to: '/admin/map-editor', label: 'Editor', icon: '▦' },
  { to: '/admin/bookings', label: 'Bookings', icon: '◷' },
  { to: '/admin/reports', label: 'Reports', icon: '◔' },
];

/** Thumb-reachable tab bar on phones; the top navbar keeps the long tail of links. */
export default function MobileNav() {
  const { isStaff } = useAuth();
  const links = isStaff ? STAFF_LINKS : STUDENT_LINKS;

  return (
    <nav className="native-safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/95 backdrop-blur lg:hidden">
      <div className="grid grid-cols-4">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            className={({ isActive }) =>
              `flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                isActive ? 'text-sky-300' : 'text-slate-500 hover:text-slate-300'
              }`
            }
          >
            <span className="text-lg leading-none" aria-hidden="true">
              {link.icon}
            </span>
            {link.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
