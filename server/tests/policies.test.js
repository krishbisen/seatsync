const store = require('../src/db/jsonStore');
const Library = require('../src/models/Library');
const Zone = require('../src/models/Zone');
const Seat = require('../src/models/Seat');
const User = require('../src/models/User');
const Booking = require('../src/models/Booking');
const bookingService = require('../src/services/bookingService');
const layoutService = require('../src/services/layoutService');
const accessService = require('../src/services/accessService');
const { seedDatabase } = require('../src/seed/seed');
const { zonedParts, zonedTimeToUtc } = require('../src/utils/time');

const TZ = 'Asia/Kolkata';

async function fresh() {
  store.reset();
  await seedDatabase({ force: true });
  return Library.primary();
}

function localTomorrowAt(hour, minute = 0) {
  const now = new Date();
  const local = zonedParts(new Date(now.getTime() + 24 * 60 * 60 * 1000), TZ);
  return zonedTimeToUtc(
    { year: local.year, month: local.month, day: local.day, hour, minute },
    TZ
  );
}

function freeSeat(zoneId) {
  const busy = new Set(
    Booking.collection
      .find((b) => Booking.ACTIVE_STATUSES.includes(b.status))
      .map((b) => b.resourceId)
  );
  return Seat.collection.find((s) => !s.isBlocked && !busy.has(s._id) && (!zoneId || s.zoneId === zoneId))[0];
}

const range = (start, mins) => ({
  start: start.toISOString(),
  end: new Date(start.getTime() + mins * 60000).toISOString(),
});

describe('library timezone and booking policy', () => {
  let student;
  let librarian;

  beforeEach(async () => {
    await fresh();
    student = User.findByEmail('student@seatsync.dev');
    librarian = User.findByEmail('librarian@seatsync.dev');
  });

  test('a 09:00 IST booking is inside opening hours', async () => {
    const seat = freeSeat();
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(localTomorrowAt(9), 60),
    });
    expect(booking.status).toBe('booked');
  });

  test('a 06:00 IST booking is rejected with the opening time', async () => {
    const seat = freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(6), 60),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('opens at 07:00') });
  });

  test('unaligned start times are rejected instead of falsely conflicting', async () => {
    const seat = freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(10, 7), 30),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('15-minute') });
  });

  test('bookings further than the advance window are rejected', async () => {
    const seat = freeSeat();
    const far = localTomorrowAt(10);
    far.setUTCDate(far.getUTCDate() + 20);
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(far, 60),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('days ahead') });
  });

  test('the active-booking cap is enforced', async () => {
    layoutService.updateLibrary({ settings: { maxActiveBookings: 2 } });
    const seats = [freeSeat(), freeSeat(), freeSeat()].filter(Boolean);

    await bookingService.createBooking({
      user: student,
      resourceId: seats[0]._id,
      ...range(localTomorrowAt(9), 60),
    });
    await bookingService.createBooking({
      user: student,
      resourceId: seats[1]._id,
      ...range(localTomorrowAt(11), 60),
    });

    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seats[2]._id,
        ...range(localTomorrowAt(13), 60),
      })
    ).rejects.toMatchObject({ status: 429, message: expect.stringContaining('active bookings') });
  });

  test('cancelling shortly before the start records a late-cancel strike', async () => {
    const seat = freeSeat();
    const start = localTomorrowAt(9);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(start, 60),
    });

    const result = bookingService.cancelBooking({
      bookingId: booking._id,
      actor: student,
      now: new Date(start.getTime() - 10 * 60000),
    });

    expect(result.lateCancel).toBe(true);
    const after = User.findById(student._id);
    expect(after.strikes.some((s) => s.reason === 'late_cancel')).toBe(true);
  });

  test('approval-gated zones become bookable after a librarian approves', async () => {
    const zone = Zone.collection.findOne((z) => z.rules?.requiresApproval === true);
    const seat = freeSeat(zone._id);
    const window = range(localTomorrowAt(10), 60);

    await expect(
      bookingService.createBooking({ user: student, resourceId: seat._id, ...window })
    ).rejects.toMatchObject({ status: 403 });

    const request = accessService.requestAccess({ user: student, zoneId: zone._id });
    expect(request.status).toBe('pending');

    accessService.decide({
      requestId: request._id,
      actor: librarian,
      status: 'approved',
    });

    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...window,
    });
    expect(booking.status).toBe('booked');
  });
});
