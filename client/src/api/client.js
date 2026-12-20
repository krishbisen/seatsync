import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || '/api';

export const http = axios.create({ baseURL: API_URL, timeout: 20000 });

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('seatsync.token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const body = error.response?.data;
    const isNetwork = !error.response;
    const wrapped = new Error(
      isNetwork
        ? 'Cannot reach the server. Check that the API is running and the address is correct.'
        : body?.message || error.message || 'Something went wrong'
    );
    wrapped.status = error.response?.status;
    wrapped.code = body?.code;
    throw wrapped;
  }
);

const unwrap = (promise) => promise.then((body) => body.data);

export const api = {
  auth: {
    login: (payload) => unwrap(http.post('/auth/login', payload)),
    register: (payload) => unwrap(http.post('/auth/register', payload)),
    me: () => unwrap(http.get('/auth/me')),
  },
  library: {
    get: () => unwrap(http.get('/library')),
    update: (payload) => unwrap(http.put('/library', payload)),
  },
  floors: {
    list: () => unwrap(http.get('/floors')),
    create: (payload) => unwrap(http.post('/floors', payload)),
    update: (id, payload) => unwrap(http.put(`/floors/${id}`, payload)),
    remove: (id) => unwrap(http.delete(`/floors/${id}`)),
    saveLayout: (id, payload) => unwrap(http.put(`/floors/${id}/layout`, payload)),
  },
  zones: {
    list: (floorId) => unwrap(http.get('/zones', { params: { floorId } })),
    create: (payload) => unwrap(http.post('/zones', payload)),
    update: (id, payload) => unwrap(http.put(`/zones/${id}`, payload)),
    remove: (id) => unwrap(http.delete(`/zones/${id}`)),
  },
  seats: {
    list: (params) => unwrap(http.get('/seats', { params })),
    availability: (params) => unwrap(http.get('/seats/availability', { params })),
    create: (payload) => unwrap(http.post('/seats', payload)),
    bulkCreate: (payload) => unwrap(http.post('/seats/bulk', payload)),
    update: (id, payload) => unwrap(http.put(`/seats/${id}`, payload)),
    block: (id, isBlocked) => unwrap(http.patch(`/seats/${id}/block`, { isBlocked })),
    remove: (id) => unwrap(http.delete(`/seats/${id}`)),
  },
  bookings: {
    create: (payload) => unwrap(http.post('/bookings', payload)),
    mine: (status) => unwrap(http.get('/bookings/mine', { params: { status } })),
    get: (id) => unwrap(http.get(`/bookings/${id}`)),
    cancel: (id, reason) => unwrap(http.post(`/bookings/${id}/cancel`, { reason })),
    checkIn: (id) => unwrap(http.post(`/bookings/${id}/check-in`)),
    extend: (id, end, tzOffset) => unwrap(http.patch(`/bookings/${id}/extend`, { end, tzOffset })),
  },
  access: {
    mine: () => unwrap(http.get('/access-requests/mine')),
    request: (payload) => unwrap(http.post('/access-requests', payload)),
    adminList: (status) => unwrap(http.get('/admin/access-requests', { params: { status } })),
    decide: (id, status, note) =>
      unwrap(http.patch(`/admin/access-requests/${id}`, { status, note })),
  },
  announcements: {
    list: () => unwrap(http.get('/announcements')),
    adminList: () => unwrap(http.get('/admin/announcements')),
    suggestions: () => unwrap(http.get('/admin/announcement-suggestions')),
    create: (payload) => unwrap(http.post('/admin/announcements', payload)),
    update: (id, payload) => unwrap(http.put(`/admin/announcements/${id}`, payload)),
    remove: (id) => unwrap(http.delete(`/admin/announcements/${id}`)),
  },
  admin: {
    stats: () => unwrap(http.get('/admin/stats')),
    reports: () => unwrap(http.get('/admin/reports')),
    bookings: (params) => http.get('/admin/bookings', { params }).then((body) => body),
    cancelBooking: (id, reason) => unwrap(http.post(`/admin/bookings/${id}/cancel`, { reason })),
    members: (search) => unwrap(http.get('/admin/members', { params: { search } })),
    suspend: (id, hours) => unwrap(http.post(`/admin/members/${id}/suspend`, { hours })),
    unsuspend: (id) => unwrap(http.post(`/admin/members/${id}/unsuspend`)),
    resetPin: (id) => unwrap(http.post(`/admin/members/${id}/pin`)),
    auditLogs: () => unwrap(http.get('/admin/audit-logs')),
  },
};
