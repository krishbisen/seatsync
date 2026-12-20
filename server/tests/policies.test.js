const store = require('../src/db/store');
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
  await store.connect();
  await store.reset();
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

async function freeSeat(zoneId) {
  const busy = new Set((await Booking.listActive()).map((b) => b.resourceId));
  const seats = await Seat.collection.find({ isBlocked: false });
  return seats.find((s) => !busy.has(s._id) && (!zoneId || s.zoneId === zoneId));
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
    student = await User.findByEmail('cs21b001@college.ac.in');
    librarian = await User.findByEmail('librarian@seatsync.dev');
  });

  test('a 09:00 IST booking is inside opening hours', async () => {
    const seat = await freeSeat();
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(localTomorrowAt(9), 60),
    });
    expect(booking.status).toBe('booked');
  });

  test('a 06:00 IST booking is accepted — the library opens at 06:00', async () => {
    const seat = await freeSeat();
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(localTomorrowAt(6), 60),
    });
    expect(booking.status).toBe('booked');
  });

  test('a 05:00 IST booking is rejected with the opening time', async () => {
    const seat = await freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(5), 60),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('opens at 06:00') });
  });

  test('unaligned start times are rejected instead of falsely conflicting', async () => {
    const seat = await freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(10, 7), 30),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('15-minute') });
  });

  test('bookings further than the advance window are rejected', async () => {
    const seat = await freeSeat();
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
    await layoutService.updateLibrary({ settings: { maxActiveBookings: 2 } });
    const seats = (await Promise.all([freeSeat(), freeSeat(), freeSeat()])).filter(Boolean);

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
    const seat = await freeSeat();
    const start = localTomorrowAt(9);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(start, 60),
    });

    const result = await bookingService.cancelBooking({
      bookingId: booking._id,
      actor: student,
      now: new Date(start.getTime() - 10 * 60000),
    });

    expect(result.lateCancel).toBe(true);
    const after = await User.findById(student._id);
    expect(after.strikes.some((s) => s.reason === 'late_cancel')).toBe(true);
  });

  test('approval-gated zones become bookable after a librarian approves', async () => {
    const zones = await Zone.collection.find({ 'rules.requiresApproval': true });
    const zone = zones[0];
    const seat = await freeSeat(zone._id);
    const window = range(localTomorrowAt(10), 60);

    await expect(
      bookingService.createBooking({ user: student, resourceId: seat._id, ...window })
    ).rejects.toMatchObject({ status: 403 });

    const request = await accessService.requestAccess({ user: student, zoneId: zone._id });
    expect(request.status).toBe('pending');

    await accessService.decide({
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

  test('a session shorter than the one-hour minimum is rejected', async () => {
    const seat = await freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(9), 30),
      })
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('Minimum booking length is 60'),
    });
  });

  test('a seat must be reserved at least an hour before the session', async () => {
    const seat = await freeSeat();
    const start = localTomorrowAt(10);
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(start, 60),
        // Only 20 minutes of notice: rejected by the lead-time rule.
        now: new Date(start.getTime() - 20 * 60000),
      })
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining('at least 60 minutes before the start'),
    });
  });

  test('check-in opens 10 minutes before the start and is refused earlier', async () => {
    const seat = await freeSeat();
    const start = localTomorrowAt(11);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(start, 60),
    });

    await expect(
      bookingService.checkInBooking({
        bookingId: booking._id,
        user: student,
        now: new Date(start.getTime() - 30 * 60000),
      })
    ).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Check-in opens at') });

    await expect(
      bookingService.checkInBooking({
        bookingId: booking._id,
        user: student,
        now: new Date(start.getTime() - 5 * 60000),
      })
    ).resolves.toMatchObject({ status: 'checked_in' });
  });

  test('check-in is refused once the 10-minute window has closed', async () => {
    const seat = await freeSeat();
    const start = localTomorrowAt(13);
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: seat._id,
      ...range(start, 60),
    });

    await expect(
      bookingService.checkInBooking({
        bookingId: booking._id,
        user: student,
        now: new Date(start.getTime() + 20 * 60000),
      })
    ).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining('check-in window closed'),
    });
  });

  test('a member gets 3 bookings per day and a fresh quota the next day', async () => {
    await layoutService.updateLibrary({
      settings: { maxBookingsPerDay: 3, maxActiveBookings: 10, maxHoursPerDay: 12 },
    });

    for (let i = 0; i < 3; i += 1) {
      const seat = await freeSeat();
      await bookingService.createBooking({
        user: student,
        resourceId: seat._id,
        ...range(localTomorrowAt(9 + i * 2), 60),
      });
    }

    const fourth = await freeSeat();
    await expect(
      bookingService.createBooking({
        user: student,
        resourceId: fourth._id,
        ...range(localTomorrowAt(9), 60),
      })
    ).rejects.toMatchObject({
      status: 429,
      message: expect.stringContaining('quota resets tomorrow'),
    });

    // The day after is a different quota window, so booking works again.
    const dayAfter = localTomorrowAt(9);
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
    const fifth = await freeSeat();
    const booking = await bookingService.createBooking({
      user: student,
      resourceId: fifth._id,
      ...range(dayAfter, 60),
    });
    expect(booking.status).toBe('booked');
  });
});
