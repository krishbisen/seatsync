const request = require('supertest');
const { bootstrap, login, auth, isoRange, freeSeatOnFloor } = require('./helpers');
const Floor = require('../src/models/Floor');

let app;
let token;
let seat;

beforeAll(async () => {
  app = await bootstrap();
  token = await login(app, 'student@seatsync.dev', 'Student@123');
  const floor = Floor.collection.findOne(() => true);
  seat = freeSeatOnFloor(floor._id);
});

/**
 * Patch 2 regression test: the naive "check, then insert" flow lets two
 * simultaneous requests for the same seat both pass. With the bucket lock in
 * createBooking exactly one request must win and the other must get a 409.
 */
test('two simultaneous requests for one seat produce exactly one booking', async () => {
  const range = isoRange(14, 60);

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
  const base = isoRange(17, 60);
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
