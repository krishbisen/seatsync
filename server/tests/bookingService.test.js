const store = require('../src/db/store');
const Seat = require('../src/models/Seat');
const Library = require('../src/models/Library');
const User = require('../src/models/User');
const Booking = require('../src/models/Booking');
const layoutService = require('../src/services/layoutService');
const bookingService = require('../src/services/bookingService');
const strikeService = require('../src/services/strikeService');
const { runAutoRelease } = require('../src/jobs/autoRelease');
const { seedDatabase } = require('../src/seed/seed');
const { dayBoundsInZone } = require('../src/utils/time');

const DAY = 24 * 60 * 60 * 1000;

async function freshLibrary() {
  await store.connect();
  await store.reset();
  await seedDatabase({ force: true });
  return Library.primary();
}

function tomorrow(hour, minute = 0) {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, hour, minute)
  );
}

/** Seats with no active booking right now, so tests never collide with seed data. */
async function seatsForBookings(count) {
  const library = await Library.primary();
  const active = await Booking.listActive();
  const busy = new Set(active.map((b) => b.resourceId));
  const seats = await Seat.listByLibrary(library._id);
  return seats.filter((s) => !s.isBlocked && !busy.has(s._id)).slice(0, count);
}

describe('booking rules (unit)', () => {
  let library;
  let student;
  let seats;

  beforeEach(async () => {
    library = await freshLibrary();
    student = await User.findByEmail('cs21b001@college.ac.in');
    seats = await seatsForBookings(6);
  });

  test('zone rules override library defaults', () => {
    const resolved = bookingService.resolveRules(
      { ...bookingService.DEFAULT_SETTINGS, maxDurationMins: 240 },
      { rules: { maxDurationMins: 90 } }
    );
    expect(resolved.maxDurationMins).toBe(90);
  });

  test('exam mode wins over zone rules', () => {
    const resolved = bookingService.resolveRules(
      {
        ...bookingService.DEFAULT_SETTINGS,
        maxDurationMins: 240,
        maxHoursPerDay: 6,
        examMode: { enabled: true, maxDurationMins: 60, maxHoursPerDay: 2 },
      },
      { rules: { maxDurationMins: 300 } }
    );
    expect(resolved.maxDurationMins).toBe(60);
    expect(resolved.maxHoursPerDay).toBe(2);
  });

  test('rejects a booking longer than the zone maximum', async () => {
    const start = tomorrow(9);
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seats[0]._id,
        start: start.toISOString(),
        end: new Date(start.getTime() + 300 * 60000).toISOString(),
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  test('rejects a booking that starts in the past', async () => {
    const start = new Date(Date.now() - 60 * 60000);
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seats[0]._id,
        start: start.toISOString(),
        end: new Date(start.getTime() + 60 * 60000).toISOString(),
      })
    ).rejects.toMatchObject({ status: 400 });
  });
  test('rejects a partially overlapping booking on the same seat', async () => {
    const base = tomorrow(10);
    await bookingService.createBooking({
      user: student,
      resourceId: seats[0]._id,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
    });

    const otherStudent = await User.findByEmail('cs21b002@college.ac.in');
    await expect(
      bookingService.createBooking({
        user: otherStudent,
        resourceId: seats[0]._id,
        start: new Date(base.getTime() + 30 * 60000).toISOString(),
        end: new Date(base.getTime() + 90 * 60000).toISOString(),
      })
    ).rejects.toMatchObject({ status: 409, code: 'BOOKING_CONFLICT' });
  });

  test('a cancelled booking releases its buckets', async () => {
    const base = tomorrow(13);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seats[1]._id,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
    });

    await bookingService.cancelBooking({ bookingId: booking._id, actor: student });

    const again = await bookingService.createBooking({
      user: student,
      resourceId: seats[1]._id,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
    });
    expect(again.status).toBe('booked');
  });

  test('enforces the daily hour cap', async () => {
    await layoutService.updateLibrary({ settings: { maxHoursPerDay: 1 } });
    const base = tomorrow(9);

    await bookingService.createBooking({
      user: student,
      resourceId: seats[2]._id,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
    });

    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seats[3]._id,
        start: new Date(base.getTime() + 3 * 3600000).toISOString(),
        end: new Date(base.getTime() + 3 * 3600000 + 60 * 60000).toISOString(),
      })
    ).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  test('refuses a blocked seat', async () => {
    const all = await Seat.listByLibrary(library._id);
    const blocked = all.find((s) => s.isBlocked);
    const start = tomorrow(15);
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: blocked._id,
        start: start.toISOString(),
        end: new Date(start.getTime() + 60 * 60000).toISOString(),
      })
    ).rejects.toMatchObject({ status: 409 });
  });

  test('availability marks other people bookings and keeps free seats free', async () => {
    const base = tomorrow(16);
    await bookingService.createBooking({
      user: student,
      resourceId: seats[0]._id,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
    });

    const otherStudent = await User.findByEmail('cs21b002@college.ac.in');
    const view = await bookingService.availability({
      floorId: seats[0].floorId,
      start: base.toISOString(),
      end: new Date(base.getTime() + 60 * 60000).toISOString(),
      user: otherStudent,
    });

    const bookedSeat = view.seats.find((s) => s._id === seats[0]._id);
    const freeSeat = view.seats.find((s) => s._id === seats[5]._id);
    expect(bookedSeat.status).toBe('booked');
    expect(freeSeat.status).toBe('free');
  });

  test('auto-release marks a no-show and issues a strike', async () => {
    const { start: localMidnight } = dayBoundsInZone(new Date(), 'Asia/Kolkata');
    // Tomorrow 10:00 IST, aligned and inside the seeded 07:00-23:00 hours.
    const start = new Date(localMidnight.getTime() + 24 * 3600000 + 10 * 3600000);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seats[0]._id,
      start: start.toISOString(),
      end: new Date(start.getTime() + 120 * 60000).toISOString(),
      now: new Date(start.getTime() - 90 * 60000),
    });

    const result = await runAutoRelease(new Date(start.getTime() + 60 * 60000));
    expect(result.noShows).toBeGreaterThanOrEqual(1);

    const updated = await Booking.findById(booking._id);
    expect(updated.status).toBe('no_show');

    const after = await User.findById(student._id);
    expect(after.strikes.length).toBeGreaterThanOrEqual(1);
  });

  test('three strikes suspend the member', async () => {
    for (let i = 0; i < 3; i += 1) {
      await strikeService.applyStrike(student._id, {
        reason: 'no_show',
        now: new Date(Date.now() + i * 1000),
      });
    }
    const updated = await User.findById(student._id);
    expect(updated.suspendedUntil).toBeTruthy();
    expect(new Date(updated.suspendedUntil).getTime()).toBeGreaterThan(Date.now() + DAY / 2);
  });
});
