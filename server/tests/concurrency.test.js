const request = require('supertest');
const { bootstrap, login, auth, isoRange, freeSeatOnFloor } = require('./helpers');
const Floor = require('../src/models/Floor');

let app;
let token;
let seat;

beforeAll(async () => {
  app = await bootstrap();
  token = await login(app, 'cs21b001@college.ac.in', 'Student@123');
  const [floor] = await Floor.collection.find({}, { sort: [{ order: 1 }], limit: 1 });
  seat = await freeSeatOnFloor(floor._id);
});

/**
 * Patch 2 regression test: the naive "check, then insert" flow lets two
 * simultaneous requests for the same seat both pass. With the bucket lock in
 * createBooking exactly one request must win and the other must get a 409.
 */
test('two simultaneous requests for one seat produce exactly one booking', async () => {
  const range = isoRange(9, 60);

  const [a, b] = await Promise.all([
    request(app).post('/api/bookings').set(auth(token)).send({ resourceId: seat._id, ...range }),
    request(app).post('/api/bookings').set(auth(token)).send({ resourceId: seat._id, ...range }),
  ]);

  const statuses = [a.status, b.status].sort();
  expect(statuses).toEqual([201, 409]);

  const winner = a.status === 201 ? a : b;
  expect(winner.body.data.seatLabel).toBe(seat.label);

  const loser = a.status === 409 ? a : b;
  expect(loser.body.code).toBe('BOOKING_CONFLICT');
});

test('adjacent slots after an existing booking are allowed', async () => {
  const base = isoRange(11, 60);
  const second = {
    start: base.end,
    end: new Date(new Date(base.end).getTime() + 60 * 60000).toISOString(),
  };

  const first = await request(app)
    .post('/api/bookings')
    .set(auth(token))
    .send({ resourceId: seat._id, ...base });
  expect(first.status).toBe(201);

  const next = await request(app)
    .post('/api/bookings')
    .set(auth(token))
    .send({ resourceId: seat._id, ...second });
  expect(next.status).toBe(201);
});

test('two different members racing for one seat produce one 201 and one 409', async () => {
  // Two brand-new accounts, so seeded bookings and caps cannot mask the race.
  const register = (localPart, name) =>
    request(app)
      .post('/api/auth/register')
      .send({ name, email: `${localPart}@college.ac.in`, password: 'Password@123' });

  const one = await register('race001', 'Racer One');
  const two = await register('race002', 'Racer Two');
  expect(one.status).toBe(201);
  expect(two.status).toBe(201);

  const range = isoRange(15, 60);
  const [a, b] = await Promise.all([
    request(app)
      .post('/api/bookings')
      .set(auth(one.body.data.token))
      .send({ resourceId: seat._id, ...range }),
    request(app)
      .post('/api/bookings')
      .set(auth(two.body.data.token))
      .send({ resourceId: seat._id, ...range }),
  ]);

  expect([a.status, b.status].sort()).toEqual([201, 409]);
  const loser = a.status === 409 ? a : b;
  expect(loser.body.code).toBe('BOOKING_CONFLICT');
});
