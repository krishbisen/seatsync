const Library = require('../models/Library');
const Floor = require('../models/Floor');
const Zone = require('../models/Zone');
const Seat = require('../models/Seat');
const Room = require('../models/Room');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');

const ZONE_TYPES = [
  'reading_hall',
  'silent_zone',
  'group_room',
  'incubation',
  'computer_lab',
  'custom',
];

const BOOKING_MODES = ['seat', 'room', 'none'];

const DEFAULT_RULES = {
  maxDurationMins: 240,
  minDurationMins: 30,
  requiresApproval: false,
  allowedRoles: ['student', 'librarian', 'admin'],
  openHours: { open: '08:00', close: '22:00' },
};

async function primaryLibrary() {
  const library = await Library.primary();
  if (!library) throw new ApiError(500, 'Library is not configured');
  return library;
}

function getLibrary() {
  return primaryLibrary();
}

async function updateLibrary(patch) {
  const library = await primaryLibrary();
  const openHours = { ...library.openHours, ...(patch.openHours || {}) };
  const settingsPatch = patch.settings || {};

  const next = {
    name: patch.name ?? library.name,
    address: patch.address ?? library.address,
    timezone: patch.timezone ?? library.timezone,
    openHours,
    settings: {
      ...library.settings,
      ...settingsPatch,
      // Keep the engine's copy of open hours in sync with the library document.
      openHours,
      examMode: {
        ...(library.settings?.examMode || {}),
        ...(settingsPatch.examMode || {}),
      },
    },
  };

  const updated = await Library.update(library._id, next);
  // The timezone is validated at the edge; a bad one must never reach Intl.
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: updated.timezone || 'Asia/Kolkata' });
  } catch (err) {
    await Library.update(library._id, { timezone: library.timezone });
    throw new ApiError(400, 'Unknown timezone');
  }
  return updated;
}

async function listFloors() {
  const library = await primaryLibrary();
  const [floors, zones, seats] = await Promise.all([
    Floor.listByLibrary(library._id),
    Zone.listByLibrary(library._id),
    Seat.listByLibrary(library._id),
  ]);
  return floors.map((floor) => ({
    ...floor,
    zones: zones.filter((z) => z.floorId === floor._id),
    seatCount: seats.filter((s) => s.floorId === floor._id).length,
  }));
}

async function createFloor({ name, gridRows, gridCols, order }) {
  const library = await primaryLibrary();
  const floors = await Floor.listByLibrary(library._id);
  return Floor.create({
    libraryId: library._id,
    name,
    gridRows,
    gridCols,
    order: order ?? floors.length,
    layout: { tables: [], walls: [], doors: [] },
  });
}

async function updateFloor(floorId, patch) {
  const floor = await Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const allowed = {};
  for (const key of ['name', 'gridRows', 'gridCols', 'order']) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  return Floor.update(floorId, allowed);
}

async function deleteFloor(floorId) {
  const floor = await Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');

  const seatIds = (await Seat.listByFloor(floorId)).map((s) => s._id);
  if (seatIds.length) {
    const active = await Booking.collection.find({
      resourceId: { $in: seatIds },
      status: { $in: Booking.ACTIVE_STATUSES },
    });
    if (active.length) {
      throw new ApiError(409, 'Cannot delete a floor that has active bookings', 'BOOKING_CONFLICT');
    }
  }

  await Seat.removeByFloor(floorId);
  const zones = await Zone.listByFloor(floorId);
  await Promise.all(zones.map((z) => Zone.remove(z._id)));
  const rooms = await Room.listByFloor(floorId);
  await Promise.all(rooms.map((r) => Room.remove(r._id)));
  await Floor.remove(floorId);
  return { deleted: true };
}
async function listZones(floorId) {
  const library = await primaryLibrary();
  const [zones, seats] = await Promise.all([
    floorId ? Zone.listByFloor(floorId) : Zone.listByLibrary(library._id),
    Seat.listByLibrary(library._id),
  ]);
  return zones.map((zone) => ({
    ...zone,
    seatCount: seats.filter((s) => s.zoneId === zone._id).length,
  }));
}

function normaliseZonePayload(payload, libraryId, floorId) {
  // Only store what the librarian actually set. Stamping the full default set
  // here would freeze library-level rules out of every new zone.
  const rules = {};
  const source = payload.rules || {};
  for (const key of [
    'maxDurationMins',
    'minDurationMins',
    'requiresApproval',
    'allowedRoles',
    'openHours',
    'graceMinutes',
  ]) {
    if (source[key] !== undefined) rules[key] = source[key];
  }

  return {
    libraryId,
    floorId: payload.floorId || floorId,
    name: payload.name,
    type: ZONE_TYPES.includes(payload.type) ? payload.type : 'reading_hall',
    color: payload.color || '#38bdf8',
    bookingMode: BOOKING_MODES.includes(payload.bookingMode) ? payload.bookingMode : 'seat',
    capacity: payload.capacity ?? null,
    rules,
  };
}

async function createZone(payload) {
  const library = await primaryLibrary();
  const floor = await Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  return Zone.create(normaliseZonePayload(payload, library._id, floor._id));
}

async function updateZone(zoneId, payload) {
  const zone = await Zone.findById(zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');

  const patch = {};
  for (const key of ['name', 'type', 'color', 'bookingMode', 'capacity']) {
    if (payload[key] !== undefined) patch[key] = payload[key];
  }
  if (payload.rules) {
    const rules = { ...zone.rules, ...payload.rules };
    if (payload.rules.openHours) {
      rules.openHours = { ...zone.rules?.openHours, ...payload.rules.openHours };
    }
    patch.rules = rules;
  }
  return Zone.update(zoneId, patch);
}

async function deleteZone(zoneId) {
  const zone = await Zone.findById(zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');
  const seatCount = (await Seat.listByZone(zoneId)).length;
  if (seatCount) {
    throw new ApiError(
      409,
      `Zone still has ${seatCount} seat(s). Move or delete them first.`,
      'BOOKING_CONFLICT'
    );
  }
  await Zone.remove(zoneId);
  return { deleted: true };
}

function assertCellInBounds(floor, seat) {
  if (seat.x < 0 || seat.x >= floor.gridCols || seat.y < 0 || seat.y >= floor.gridRows) {
    throw new ApiError(
      400,
      `Seat ${seat.label} is outside the ${floor.gridCols}x${floor.gridRows} grid`
    );
  }
}

async function listSeats({ floorId, zoneId } = {}) {
  const library = await primaryLibrary();
  let seats = await Seat.listByLibrary(library._id);
  if (floorId) seats = seats.filter((s) => s.floorId === floorId);
  if (zoneId) seats = seats.filter((s) => s.zoneId === zoneId);
  return seats;
}

async function createSeat(payload) {
  const library = await primaryLibrary();
  const floor = await Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const zone = await Zone.findById(payload.zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');

  assertCellInBounds(floor, payload);
  const existing = await Seat.listByFloor(floor._id);
  if (existing.some((s) => s.label.toLowerCase() === String(payload.label).toLowerCase())) {
    throw new ApiError(409, `Seat label ${payload.label} already exists on this floor`);
  }
  if (existing.some((s) => s.x === payload.x && s.y === payload.y)) {
    throw new ApiError(409, 'That grid cell already has a seat');
  }

  return Seat.create({
    libraryId: library._id,
    floorId: floor._id,
    zoneId: zone._id,
    label: payload.label,
    x: payload.x,
    y: payload.y,
    rotation: payload.rotation || 0,
    features: payload.features || [],
    isBlocked: Boolean(payload.isBlocked),
  });
}
/** Fill a rectangular block of cells with sequentially labelled seats. */
async function bulkCreateSeats(payload) {
  const library = await primaryLibrary();
  const floor = await Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const zone = await Zone.findById(payload.zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');

  const existing = await Seat.listByFloor(floor._id);
  const taken = new Set(existing.map((s) => `${s.x}:${s.y}`));
  // Continue from the highest existing number, not the row count: deletions must
  // never make the next label collide with a seat that still exists.
  let seq =
    existing.reduce((highest, seat) => {
      const digits = Number.parseInt(String(seat.label || '').replace(/[^0-9]/g, ''), 10);
      return Number.isNaN(digits) ? highest : Math.max(highest, digits);
    }, 0) + 1;
  const docs = [];

  for (let r = 0; r < payload.rows; r += 1) {
    for (let c = 0; c < payload.cols; c += 1) {
      const x = payload.startCol + c;
      const y = payload.startRow + r;
      if (x >= floor.gridCols || y >= floor.gridRows) continue;
      if (taken.has(`${x}:${y}`)) continue;
      docs.push({
        libraryId: library._id,
        floorId: floor._id,
        zoneId: zone._id,
        label: `${payload.prefix || 'S'}-${String(seq).padStart(2, '0')}`,
        x,
        y,
        rotation: 0,
        features: payload.features || [],
        isBlocked: false,
      });
      seq += 1;
    }
  }

  if (!docs.length) throw new ApiError(400, 'No free cells in that block');
  return Seat.createMany(docs);
}

async function updateSeat(seatId, patch) {
  const seat = await Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');

  const allowed = {};
  for (const key of ['label', 'x', 'y', 'zoneId', 'rotation', 'features', 'isBlocked']) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  if (allowed.x !== undefined || allowed.y !== undefined) {
    const floor = await Floor.findById(seat.floorId);
    assertCellInBounds(floor, {
      label: seat.label,
      x: allowed.x ?? seat.x,
      y: allowed.y ?? seat.y,
    });
  }
  return Seat.update(seatId, allowed);
}

async function setSeatBlocked(seatId, isBlocked) {
  const seat = await Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  return Seat.update(seatId, { isBlocked: Boolean(isBlocked) });
}

async function deleteSeat(seatId) {
  const seat = await Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  const active = await Booking.collection.find({
    resourceId: seatId,
    status: { $in: Booking.ACTIVE_STATUSES },
  });
  if (active.length) {
    throw new ApiError(409, 'Seat has an active booking and cannot be deleted', 'BOOKING_CONFLICT');
  }
  await Seat.remove(seatId);
  return { deleted: true };
}
/**
 * Single PUT that saves a whole floor.
 * Seats are matched by id first (so renaming keeps history), then by label. A
 * seat missing from the payload is removed unless it still holds an active
 * booking, in which case it is reported back as skipped.
 */
async function saveLayout(floorId, payload) {
  const floor = await Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');

  const zoneIds = new Set((await Zone.listByFloor(floorId)).map((z) => z._id));
  const existing = await Seat.listByFloor(floorId);
  const byLabel = new Map(existing.map((s) => [s.label, s]));
  const byId = new Map(existing.map((s) => [s._id, s]));
  const seenLabels = new Set();
  const matchedIds = new Set();
  const cells = new Set();
  const result = { created: 0, updated: 0, skipped: [] };

  for (const incoming of payload.seats || []) {
    const label = String(incoming.label || '').trim();
    if (!label) throw new ApiError(400, 'Every seat needs a label');
    if (seenLabels.has(label)) throw new ApiError(400, `Duplicate seat label ${label}`);
    seenLabels.add(label);

    if (!zoneIds.has(incoming.zoneId)) {
      throw new ApiError(400, `Seat ${label} references a zone from another floor`);
    }
    if (
      incoming.x < 0 ||
      incoming.x >= payload.gridCols ||
      incoming.y < 0 ||
      incoming.y >= payload.gridRows
    ) {
      throw new ApiError(400, `Seat ${label} falls outside the new grid`);
    }
    const cellKey = `${incoming.x}:${incoming.y}`;
    if (cells.has(cellKey)) throw new ApiError(400, `Two seats share cell ${cellKey}`);
    cells.add(cellKey);

    const patch = {
      label,
      x: incoming.x,
      y: incoming.y,
      zoneId: incoming.zoneId,
      isBlocked: Boolean(incoming.isBlocked),
      features: incoming.features || [],
    };

    // Prefer the stable id so renaming a seat keeps its booking history.
    const existingSeat = byId.get(incoming.id || incoming._id) || byLabel.get(label);
    if (existingSeat) {
      await Seat.update(existingSeat._id, patch);
      matchedIds.add(existingSeat._id);
      result.updated += 1;
    } else {
      await Seat.create({ libraryId: floor.libraryId, floorId: floor._id, rotation: 0, ...patch });
      result.created += 1;
    }
  }

  for (const seat of existing) {
    if (matchedIds.has(seat._id) || seenLabels.has(seat.label)) continue;
    const active = await Booking.collection.find({
      resourceId: seat._id,
      status: { $in: Booking.ACTIVE_STATUSES },
    });
    if (active.length) {
      result.skipped.push(seat.label);
      continue;
    }
    await Seat.remove(seat._id);
  }

  await Floor.update(floorId, {
    gridRows: payload.gridRows,
    gridCols: payload.gridCols,
    layout: payload.layout || floor.layout,
  });

  return {
    ...result,
    seats: await Seat.listByFloor(floorId),
    floor: await Floor.findById(floorId),
  };
}

module.exports = {
  ZONE_TYPES,
  BOOKING_MODES,
  DEFAULT_RULES,
  getLibrary,
  updateLibrary,
  listFloors,
  createFloor,
  updateFloor,
  deleteFloor,
  listZones,
  createZone,
  updateZone,
  deleteZone,
  listSeats,
  createSeat,
  bulkCreateSeats,
  updateSeat,
  setSeatBlocked,
  deleteSeat,
  saveLayout,
};
