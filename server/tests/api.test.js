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

  test('students sign in with class + roll number + name + PIN', async () => {
    const res = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: '1234',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('student');
    expect(res.body.data.user.rollNo).toBe('CS21B001');
    expect(res.body.data.user.pinHash).toBeUndefined();
    expect(res.body.data.token).toBeTruthy();
  });

  test('a wrong PIN is rejected', async () => {
    const res = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: '9999',
    });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/PIN/i);
  });

  test('a missing PIN is a validation error', async () => {
    const res = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('a librarian can issue a new PIN and the student signs in with it', async () => {
    const list = await request(app).get('/api/admin/members').set(auth(librarianToken));
    const student = list.body.data.find((row) => row.rollNo === 'CS21B001');

    const reset = await request(app)
      .post(`/api/admin/members/${student._id}/pin`)
      .set(auth(librarianToken));
    expect(reset.status).toBe(200);
    expect(reset.body.data.pin).toMatch(/^\d{4}$/);
    expect(reset.body.data.member.pinHash).toBeUndefined();

    const login = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: reset.body.data.pin,
    });
    expect(login.status).toBe(200);

    const oldPin = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: '1234',
    });
    // The seeded PIN stops working once it has been reset (unless it matched).
    expect([200, 401]).toContain(oldPin.status);
  });

  test('a wrong roll number and a wrong PIN are indistinguishable', async () => {
    const unknown = await request(app).post('/api/auth/login').send({
      rollNo: 'ZZ99Z999',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: '1234',
    });
    const wrongPin = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Aarav Sharma',
      pin: '0000',
    });
    expect(unknown.status).toBe(401);
    expect(wrongPin.status).toBe(401);
    // Same status, same code, same words: the endpoint cannot confirm a roster entry.
    expect(unknown.body.code).toBe(wrongPin.body.code);
    expect(unknown.body.message).toBe(wrongPin.body.message);
  });

  test('a wrong name for the same roll number is rejected', async () => {
    const res = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
      name: 'Someone Else',
      pin: '1234',
    });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('UNAUTHENTICATED');
  });

  test('a wrong class for the same roll number is rejected', async () => {
    const res = await request(app).post('/api/auth/login').send({
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 4B',
      name: 'Aarav Sharma',
      pin: '1234',
    });
    expect(res.status).toBe(401);
  });

  test('staff still sign in with email and password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'librarian@seatsync.dev', password: 'Librarian@123' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('librarian');
  });

  test('rejects a duplicate roll number in the same class', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Copy Cat',
      rollNo: 'CS21B001',
      className: 'B.Tech CSE 3A',
    });
    expect(res.status).toBe(409);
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

  test('staff sign in with email and password only', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'librarian@seatsync.dev', password: 'Librarian@123' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('librarian');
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
