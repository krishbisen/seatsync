import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AppShell from './components/common/AppShell';
import ProtectedRoute from './components/common/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

import Login from './pages/auth/Login';
import StaffLogin from './pages/auth/StaffLogin';
import Register from './pages/auth/Register';
import Home from './pages/student/Home';
import SeatMap from './pages/student/SeatMap';
import MyBookings from './pages/student/MyBookings';
import Profile from './pages/student/Profile';
import NotFound from './pages/student/NotFound';

import Dashboard from './pages/admin/Dashboard';
import MapEditorPage from './pages/admin/MapEditorPage';
import Zones from './pages/admin/Zones';
import AdminBookings from './pages/admin/AdminBookings';
import Approvals from './pages/admin/Approvals';
import Updates from './pages/admin/Updates';
import Members from './pages/admin/Members';
import Reports from './pages/admin/Reports';
import Settings from './pages/admin/Settings';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/staff" element={<StaffLogin />} />
            <Route path="/register" element={<Register />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route index element={<Home />} />
                <Route path="map" element={<SeatMap />} />
                <Route path="bookings" element={<MyBookings />} />
                <Route path="profile" element={<Profile />} />

                <Route element={<ProtectedRoute roles={['librarian', 'admin']} />}>
                  <Route path="admin" element={<Dashboard />} />
                  <Route path="admin/map-editor" element={<MapEditorPage />} />
                  <Route path="admin/zones" element={<Zones />} />
                  <Route path="admin/bookings" element={<AdminBookings />} />
                  <Route path="admin/approvals" element={<Approvals />} />
                  <Route path="admin/updates" element={<Updates />} />
                  <Route path="admin/members" element={<Members />} />
                  <Route path="admin/reports" element={<Reports />} />
                  <Route path="admin/settings" element={<Settings />} />
                </Route>

                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
