const request = require('supertest');
const createApp = require('../src/app');
const store = require('../src/db/store');
const Seat = require('../src/models/Seat');
const { seedDatabase } = require('../src/seed/seed');

async function bootstrap() {
  await store.connect();
  await store.reset();
  await seedDatabase({ force: true });
  return createApp();
}

async function login(app, email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${JSON.stringify(res.body)}`);
  return res.body.data.token;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** Tomorrow at hh:mm UTC — always in the future and inside 07:00-23:00. */
function tomorrowAt(hour, minute = 0) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, hour, minute)
  );
}

function isoRange(hour, durationMins = 60, minute = 0) {
  const start = tomorrowAt(hour, minute);
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + durationMins * 60000).toISOString(),
  };
}

async function freeSeatOnFloor(floorId, excludeIds = []) {
  const seats = await Seat.listByFloor(floorId);
  return seats.find((s) => !s.isBlocked && !excludeIds.includes(s._id));
}

module.exports = {
  bootstrap,
  login,
  auth,
  tomorrowAt,
  isoRange,
  freeSeatOnFloor,
  Seat,
};
