const bcrypt = require('bcryptjs');
const store = require('../db/store');
const Library = require('../models/Library');
const Floor = require('../models/Floor');
const Zone = require('../models/Zone');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const BookingSlot = require('../models/BookingSlot');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const Announcement = require('../models/Announcement');
const { bucketsFor, floorToBucket } = require('../utils/time');

const DEMO_USERS = [
  {
    name: 'Aarav Sharma',
    email: 'cs21b001@college.ac.in',
    rollNo: 'CS21B001',
    className: 'B.Tech CSE 3A',
    password: 'Student@123',
    pin: '1234',
    role: 'student',
    memberId: 'CS21B001',
  },
  {
    name: 'Diya Nair',
    email: 'cs21b002@college.ac.in',
    rollNo: 'CS21B002',
    className: 'B.Tech CSE 3A',
    password: 'Student@123',
    pin: '1234',
    role: 'student',
    memberId: 'CS21B002',
  },
  {
    name: 'Meera Iyer',
    email: 'librarian@seatsync.dev',
    password: 'Librarian@123',
    role: 'librarian',
    memberId: 'SS-2001',
  },
  {
    name: 'Krish Bisen',
    email: 'admin@seatsync.dev',
    password: 'Admin@123',
    role: 'admin',
    memberId: 'SS-2002',
  },
];

const ZONES_SPEC = [
  {
    name: 'Reading Hall A',
    floorIndex: 0,
    type: 'reading_hall',
    color: '#38bdf8',
    bookingMode: 'seat',
    rules: { maxDurationMins: 240, minDurationMins: 60, requiresApproval: false },
    cols: [0, 1, 2, 3],
  },
  {
    name: 'Silent Zone',
    floorIndex: 0,
    type: 'silent_zone',
    color: '#a78bfa',
    bookingMode: 'seat',
    rules: { maxDurationMins: 180, minDurationMins: 60, requiresApproval: false },
    cols: [5, 6, 7, 8, 9],
  },
  {
    name: 'Computer Lab',
    floorIndex: 1,
    type: 'computer_lab',
    color: '#34d399',
    bookingMode: 'seat',
    rules: { maxDurationMins: 120, minDurationMins: 60, requiresApproval: false },
    cols: [0, 1, 2, 3],
  },
  {
    name: 'Incubation Center',
    floorIndex: 1,
    type: 'incubation',
    color: '#fbbf24',
    bookingMode: 'seat',
    rules: { maxDurationMins: 240, minDurationMins: 60, requiresApproval: true },
    cols: [5, 6, 7, 8, 9],
  },
];

const FEATURES = ['power', 'window', 'quiet', 'monitor', 'ergonomic'];

async function seedDatabase({ force = false } = {}) {
  const existingLibrary = await Library.primary();
  if (existingLibrary && !force) {
    return { seeded: false, libraryId: existingLibrary._id };
  }

  if (force) {
    for (const name of store.collections) {
      await store.collection(name).replaceAll([]);
    }
  }

  const library =
    (await Library.primary()) ||
    (await Library.create({
      name: 'Frigga Central Library',
      address: 'MG Road, Bengaluru 560001',
      timezone: 'Asia/Kolkata',
      openHours: { open: '06:00', close: '23:00' },
      settings: {
        maxHoursPerDay: 6,
        maxBookingsPerDay: 3,
        maxDurationMins: 240,
        // Members must stay at least an hour, book an hour ahead, and check in
        // within ten minutes either side of the start.
        minDurationMins: 60,
        minLeadMinutes: 60,
        checkInWindowMins: 10,
        graceMinutes: 10,
        strikeLimit: 3,
        suspensionHours: 24,
        strikeWindowDays: 30,
        maxAdvanceDays: 14,
        maxActiveBookings: 6,
        lateCancelMins: 30,
        openHours: { open: '06:00', close: '23:00' },
        examMode: { enabled: false, maxDurationMins: 60, maxHoursPerDay: 2 },
      },
    }));

  const floors = await Promise.all(
    ['Ground Floor', 'First Floor'].map((name, index) =>
      Floor.create({
        libraryId: library._id,
        name,
        gridRows: 6,
        gridCols: 10,
        order: index,
        layout: {
          walls: [{ x: 4, y: 0, h: 6 }],
          doors: [{ x: 4, y: 5 }],
          tables: [],
        },
      })
    )
  );

  const zones = await Promise.all(
    ZONES_SPEC.map((spec) =>
      Zone.create({
        libraryId: library._id,
        floorId: floors[spec.floorIndex]._id,
        name: spec.name,
        type: spec.type,
        color: spec.color,
        bookingMode: spec.bookingMode,
        capacity: null,
        rules: {
          maxDurationMins: spec.rules.maxDurationMins,
          minDurationMins: spec.rules.minDurationMins,
          requiresApproval: spec.rules.requiresApproval,
          allowedRoles: ['student', 'librarian', 'admin'],
          openHours: { open: '06:00', close: '23:00' },
        },
      })
    )
  );
  // Row 2 is a walkway, so the map reads like a floor plan rather than a matrix.
  const seatDocs = [];
  const seqByFloor = { 0: 1, 1: 1 };
  ZONES_SPEC.forEach((spec, zoneIndex) => {
    const floor = floors[spec.floorIndex];
    const zone = zones[zoneIndex];
    const prefix = spec.floorIndex === 0 ? 'A' : 'B';
    let seq = seqByFloor[spec.floorIndex];
    for (let y = 0; y < floor.gridRows; y += 1) {
      if (y === 2) continue;
      for (const x of spec.cols) {
        seatDocs.push({
          libraryId: library._id,
          floorId: floor._id,
          zoneId: zone._id,
          label: `${prefix}-${String(seq).padStart(2, '0')}`,
          x,
          y,
          rotation: 0,
          features: [
            FEATURES[(x + y) % FEATURES.length],
            x === 0 || x === 9 ? 'window' : 'power',
          ],
          isBlocked: false,
        });
        seq += 1;
      }
    }
    seqByFloor[spec.floorIndex] = seq;
  });
  const createdSeats = await Seat.createMany(seatDocs);

  // One seat is blocked by the librarian for maintenance.
  if (createdSeats[7]) await Seat.update(createdSeats[7]._id, { isBlocked: true });

  const users = [];
  for (const demo of DEMO_USERS) {
    users.push(
      await User.create({
        name: demo.name,
        email: demo.email,
        rollNo: demo.rollNo || null,
        className: demo.className || null,
        passwordHash: await bcrypt.hash(demo.password, 10),
        pinHash: demo.pin ? await bcrypt.hash(demo.pin, 10) : null,
        role: demo.role,
        libraryId: library._id,
        memberId: demo.memberId,
        strikes: [],
        suspendedUntil: null,
        isApproved: true,
      })
    );
  }
  const student = users[0];
  const student2 = users[1];

  /** Direct insert used only by the seed to build realistic history. */
  const addBooking = async ({ user, seat, start, end, status }) => {
    const durationMins = Math.round((end.getTime() - start.getTime()) / 60000);
    const booking = await Booking.create({
      userId: user._id,
      userName: user.name,
      libraryId: library._id,
      resourceType: 'seat',
      resourceId: seat._id,
      seat: seat._id,
      seatLabel: seat.label,
      zoneId: seat.zoneId,
      floorId: seat.floorId,
      start: start.toISOString(),
      end: end.toISOString(),
      durationMins,
      status,
      checkedInAt: status === 'checked_in' ? start.toISOString() : null,
      attendees: [],
    });
    if (['booked', 'checked_in'].includes(status)) {
      await BookingSlot.insertMany(
        bucketsFor(start, end).map((bucketStart) => ({
          resourceId: seat._id,
          resourceType: 'seat',
          bucketStart,
          bookingId: booking._id,
        }))
      );
    }
    return booking;
  };

  const now = new Date();
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const at = (dayOffset, hour, minute = 0) =>
    new Date(todayStart.getTime() + dayOffset * 86400000 + hour * 3600000 + minute * 60000);

  // Six days of history, three bookings per day, a few no-shows for the charts.
  for (let day = -6; day <= -1; day += 1) {
    for (let i = 0; i < 3; i += 1) {
      const seat = createdSeats[(Math.abs(day) * 7 + i * 3) % createdSeats.length];
      await addBooking({
        user: i % 2 === 0 ? student : student2,
        seat,
        start: at(day, 9 + i * 3),
        end: at(day, 11 + i * 3),
        status: day % 2 === 0 && i === 2 ? 'no_show' : 'completed',
      });
    }
  }

  // One live checked-in booking plus one upcoming booking for today's demo.
  const liveSeat = createdSeats.find((s) => !s.isBlocked && s.floorId === floors[0]._id);
  const upcomingSeat = createdSeats.find(
    (s) => !s.isBlocked && s._id !== liveSeat._id && s.floorId === floors[0]._id
  );
  const nowMins = now.getUTCHours() * 60 + now.getUTCMinutes();

  if (nowMins > 8 * 60 && nowMins < 20 * 60 && liveSeat) {
    const start = floorToBucket(new Date(now.getTime() - 30 * 60000));
    await addBooking({
      user: student2,
      seat: liveSeat,
      start,
      end: new Date(start.getTime() + 120 * 60000),
      status: 'checked_in',
    });
  }
  if (nowMins < 20 * 60 && upcomingSeat) {
    const start = floorToBucket(new Date(now.getTime() + 60 * 60000));
    await addBooking({
      user: student2,
      seat: upcomingSeat,
      start,
      end: new Date(start.getTime() + 120 * 60000),
      status: 'booked',
    });
  }

  await Announcement.create({
    title: 'Library timings extended during exams',
    body: 'The reading hall and silent zone stay open until 11:00 PM from Monday. Carry your ID card; entry after 9:00 PM is through the east gate.',
    pinned: true,
    expiresAt: null,
    authorId: users[2]._id,
    authorName: users[2].name,
  });
  await Announcement.create({
    title: 'New computer lab seats added',
    body: 'Ten seats in the Computer Lab are now bookable. Maximum session length in that zone is two hours.',
    pinned: false,
    expiresAt: null,
    authorId: users[2]._id,
    authorName: users[2].name,
  });

  await AuditLog.record({
    actorId: users[3]._id,
    actorName: users[3].name,
    action: 'library.seed',
    target: library._id,
    meta: { seats: createdSeats.length, zones: zones.length, floors: floors.length },
  });

  await store.flush();

  return {
    seeded: true,
    libraryId: library._id,
    users: DEMO_USERS.map((u) => ({
      email: u.email,
      password: u.password,
      pin: u.pin || null,
      role: u.role,
    })),
    floors: floors.length,
    zones: zones.length,
    seats: createdSeats.length,
  };
}

module.exports = { seedDatabase, DEMO_USERS };

if (require.main === module) {
  const force = process.argv.includes('--force');
  store
    .connect()
    .then(() => seedDatabase({ force }))
    .then(async (result) => {
      console.log(JSON.stringify(result, null, 2));
      await store.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
