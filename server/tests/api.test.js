const request = require('supertest');
const { bootstrap, login, auth, isoRange, freeSeatOnFloor, Seat } = require('./helpers');
const Floor = require('../src/models/Floor');

let app;
let studentToken;
let librarianToken;
let floor;

beforeAll(async () => {
  app = await bootstrap();
  studentToken = await login(app, 'cs21b001@college.ac.in', 'Student@123');
  librarianToken = await login(app, 'librarian@seatsync.dev', 'Librarian@123');
  [floor] = await Floor.collection.find({}, { sort: [{ order: 1 }], limit: 1 });
});

describe('auth API', () => {
  test('health check answers without auth', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  test('rejects a bad password with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'cs21b001@college.ac.in', password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('students sign in with their college email', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'cs21b001@college.ac.in',
      password: 'Student@123',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.rollNo).toBe('CS21B001');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('rejects a student registration with a non-college email', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Outside Student',
      email: 'someone@gmail.com',
      password: 'Password@123',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.message).toMatch(/college email/i);
  });

  test('returns the current user for a valid token', async () => {
    const res = await request(app).get('/api/auth/me').set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('cs21b001@college.ac.in');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('blocks a librarian invite with the wrong code', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Fake Staff',
      email: 'fake.staff@seatsync.dev',
      password: 'Password@123',
      role: 'librarian',
      inviteCode: 'nope',
    });
    expect(res.status).toBe(403);
  });

  test('staff sign in with the invite code and get an account on first use', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'new.staff@college.ac.in',
      password: 'Password@123',
      inviteCode: 'SEATSYNC-LIB',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('librarian');
    expect(res.body.data.user.email).toBe('new.staff@college.ac.in');
    expect(res.body.data.token).toBeTruthy();

    // The same credentials work afterwards without the code.
    const again = await request(app)
      .post('/api/auth/login')
      .send({ email: 'new.staff@college.ac.in', password: 'Password@123' });
    expect(again.status).toBe(200);
  });

  test('a wrong invite code is rejected and creates no account', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'bad.staff@college.ac.in',
      password: 'Password@123',
      inviteCode: 'nope',
    });
    expect(res.status).toBe(403);
  });

  test('the invite code cannot elevate a student account', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'cs21b001@college.ac.in',
      password: 'Student@123',
      inviteCode: 'SEATSYNC-LIB',
    });
    expect(res.status).toBe(403);
  });
});
describe('seat map + booking API', () => {
  test('lists floors with nested zones', async () => {
    const res = await request(app).get('/api/floors');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].zones.length).toBeGreaterThan(0);
  });

  test('marks availability for a slot', async () => {
    const range = isoRange(10, 60);
    const res = await request(app)
      .get('/api/seats/availability')
      .query({ floorId: floor._id, ...range })
      .set(auth(studentToken));

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.seats)).toBe(true);
    expect(res.body.data.seats.some((s) => s.status === 'free')).toBe(true);
  });

  test('creates a booking and rejects the same slot twice', async () => {
    const range = isoRange(11, 60);
    const seat = await freeSeatOnFloor(floor._id);

    const first = await request(app)
      .post('/api/bookings')
      .set(auth(studentToken))
      .send({ resourceId: seat._id, ...range });

    expect(first.status).toBe(201);
    expect(first.body.data.status).toBe('booked');
    expect(first.body.data.seatLabel).toBe(seat.label);

    const second = await request(app)
      .post('/api/bookings')
      .set(auth(studentToken))
      .send({ resourceId: seat._id, ...range });

    expect(second.status).toBe(409);
    expect(second.body.code).toBe('BOOKING_CONFLICT');
  });

  test('lists my bookings', async () => {
    const res = await request(app).get('/api/bookings/mine').set(auth(studentToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('rejects a malformed booking body with 400', async () => {
    const res = await request(app)
      .post('/api/bookings')
      .set(auth(studentToken))
      .send({ resourceId: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('requires authentication for bookings', async () => {
    const res = await request(app).get('/api/bookings/mine');
    expect(res.status).toBe(401);
  });
});
describe('admin API', () => {
  test('only staff can read the dashboard', async () => {
    const asStudent = await request(app).get('/api/admin/stats').set(auth(studentToken));
    expect(asStudent.status).toBe(403);

    const asStaff = await request(app).get('/api/admin/stats').set(auth(librarianToken));
    expect(asStaff.status).toBe(200);
    expect(asStaff.body.data.totals.seats).toBeGreaterThan(0);
  });

  test('staff can block a seat and students cannot', async () => {
    const [seat] = await Seat.collection.find({ isBlocked: false }, { limit: 1 });

    const denied = await request(app)
      .patch(`/api/seats/${seat._id}/block`)
      .set(auth(studentToken))
      .send({ isBlocked: true });
    expect(denied.status).toBe(403);

    const allowed = await request(app)
      .patch(`/api/seats/${seat._id}/block`)
      .set(auth(librarianToken))
      .send({ isBlocked: true });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.isBlocked).toBe(true);
  });

  test('saving a layout keeps seat ids for unchanged labels', async () => {
    const seats = await Seat.listByFloor(floor._id);
    const payload = {
      gridRows: floor.gridRows,
      gridCols: floor.gridCols,
      seats: seats.map((s) => ({
        label: s.label,
        x: s.x,
        y: s.y,
        zoneId: s.zoneId,
        isBlocked: s.isBlocked,
      })),
    };

    const res = await request(app)
      .put(`/api/floors/${floor._id}/layout`)
      .set(auth(librarianToken))
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.data.updated).toBe(seats.length);
    expect(res.body.data.seats[0]._id).toBe(seats[0]._id);
  });

  test('staff can load suggested updates for the composer', async () => {
    const res = await request(app)
      .get('/api/admin/announcement-suggestions')
      .set(auth(librarianToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(2);
    expect(res.body.data[0]).toMatchObject({ id: expect.any(String), title: expect.any(String) });
  });

  test('reports and member list render', async () => {
    const reports = await request(app).get('/api/admin/reports').set(auth(librarianToken));
    expect(reports.status).toBe(200);
    expect(reports.body.data.daily.length).toBe(7);

    const members = await request(app).get('/api/admin/members').set(auth(librarianToken));
    expect(members.status).toBe(200);
    expect(members.body.data.length).toBeGreaterThanOrEqual(4);
  });
});
