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

function primaryLibrary() {
  const library = Library.primary();
  if (!library) throw new ApiError(500, 'Library is not configured');
  return library;
}

function getLibrary() {
  return primaryLibrary();
}

function updateLibrary(patch) {
  const library = primaryLibrary();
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

  const updated = Library.update(library._id, next);
  // The timezone is validated at the edge; a bad one must never reach Intl.
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: updated.timezone || 'Asia/Kolkata' });
  } catch (err) {
    Library.update(library._id, { timezone: library.timezone });
    throw new ApiError(400, 'Unknown timezone');
  }
  return updated;
}

function listFloors() {
  const library = primaryLibrary();
  const floors = Floor.listByLibrary(library._id);
  const zones = Zone.listByLibrary(library._id);
  const seats = Seat.listByLibrary(library._id);
  return floors.map((floor) => ({
    ...floor,
    zones: zones.filter((z) => z.floorId === floor._id),
    seatCount: seats.filter((s) => s.floorId === floor._id).length,
  }));
}

function createFloor({ name, gridRows, gridCols, order }) {
  const library = primaryLibrary();
  const floors = Floor.listByLibrary(library._id);
  return Floor.create({
    libraryId: library._id,
    name,
    gridRows,
    gridCols,
    order: order ?? floors.length,
    layout: { tables: [], walls: [], doors: [] },
  });
}

function updateFloor(floorId, patch) {
  const floor = Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const allowed = {};
  for (const key of ['name', 'gridRows', 'gridCols', 'order']) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  return Floor.update(floorId, allowed);
}

function deleteFloor(floorId) {
  const floor = Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');

  const seatIds = new Set(Seat.listByFloor(floorId).map((s) => s._id));
  const active = Booking.collection.find(
    (b) => seatIds.has(b.resourceId) && Booking.ACTIVE_STATUSES.includes(b.status)
  );
  if (active.length) {
    throw new ApiError(409, 'Cannot delete a floor that has active bookings', 'BOOKING_CONFLICT');
  }

  Seat.removeByFloor(floorId);
  Zone.listByFloor(floorId).forEach((z) => Zone.remove(z._id));
  Room.listByFloor(floorId).forEach((r) => Room.remove(r._id));
  Floor.remove(floorId);
  return { deleted: true };
}

function listZones(floorId) {
  const library = primaryLibrary();
  const zones = floorId ? Zone.listByFloor(floorId) : Zone.listByLibrary(library._id);
  const seats = Seat.listByLibrary(library._id);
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

function createZone(payload) {
  const library = primaryLibrary();
  const floor = Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  return Zone.create(normaliseZonePayload(payload, library._id, floor._id));
}

function updateZone(zoneId, payload) {
  const zone = Zone.findById(zoneId);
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

function deleteZone(zoneId) {
  const zone = Zone.findById(zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');
  const seatCount = Seat.listByZone(zoneId).length;
  if (seatCount) {
    throw new ApiError(
      409,
      `Zone still has ${seatCount} seat(s). Move or delete them first.`,
      'BOOKING_CONFLICT'
    );
  }
  Zone.remove(zoneId);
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

function listSeats({ floorId, zoneId } = {}) {
  const library = primaryLibrary();
  let seats = Seat.listByLibrary(library._id);
  if (floorId) seats = seats.filter((s) => s.floorId === floorId);
  if (zoneId) seats = seats.filter((s) => s.zoneId === zoneId);
  return seats;
}

function createSeat(payload) {
  const library = primaryLibrary();
  const floor = Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const zone = Zone.findById(payload.zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');

  assertCellInBounds(floor, payload);
  const existing = Seat.listByFloor(floor._id);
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
function bulkCreateSeats(payload) {
  const library = primaryLibrary();
  const floor = Floor.findById(payload.floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');
  const zone = Zone.findById(payload.zoneId);
  if (!zone) throw new ApiError(404, 'Zone not found');

  const existing = Seat.listByFloor(floor._id);
  const taken = new Set(existing.map((s) => `${s.x}:${s.y}`));
  let seq = existing.length + 1;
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

function updateSeat(seatId, patch) {
  const seat = Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');

  const allowed = {};
  for (const key of ['label', 'x', 'y', 'zoneId', 'rotation', 'features', 'isBlocked']) {
    if (patch[key] !== undefined) allowed[key] = patch[key];
  }
  if (allowed.x !== undefined || allowed.y !== undefined) {
    assertCellInBounds(Floor.findById(seat.floorId), {
      label: seat.label,
      x: allowed.x ?? seat.x,
      y: allowed.y ?? seat.y,
    });
  }
  return Seat.update(seatId, allowed);
}

function setSeatBlocked(seatId, isBlocked) {
  const seat = Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  return Seat.update(seatId, { isBlocked: Boolean(isBlocked) });
}

function deleteSeat(seatId) {
  const seat = Seat.findById(seatId);
  if (!seat) throw new ApiError(404, 'Seat not found');
  const active = Booking.collection.find(
    (b) => b.resourceId === seatId && Booking.ACTIVE_STATUSES.includes(b.status)
  );
  if (active.length) {
    throw new ApiError(409, 'Seat has an active booking and cannot be deleted', 'BOOKING_CONFLICT');
  }
  Seat.remove(seatId);
  return { deleted: true };
}

/**
 * Single PUT that saves a whole floor.
 * Seats are matched by label, so existing _ids (and their booking history)
 * survive a re-save. A seat missing from the payload is removed unless it still
 * holds an active booking, in which case it is reported back as skipped.
 */
function saveLayout(floorId, payload) {
  const floor = Floor.findById(floorId);
  if (!floor) throw new ApiError(404, 'Floor not found');

  const zoneIds = new Set(Zone.listByFloor(floorId).map((z) => z._id));
  const existing = Seat.listByFloor(floorId);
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
      Seat.update(existingSeat._id, patch);
      matchedIds.add(existingSeat._id);
      result.updated += 1;
    } else {
      Seat.create({ libraryId: floor.libraryId, floorId: floor._id, rotation: 0, ...patch });
      result.created += 1;
    }
  }

  for (const seat of existing) {
    if (matchedIds.has(seat._id) || seenLabels.has(seat.label)) continue;
    const active = Booking.collection.find(
      (b) => b.resourceId === seat._id && Booking.ACTIVE_STATUSES.includes(b.status)
    );
    if (active.length) {
      result.skipped.push(seat.label);
      continue;
    }
    Seat.remove(seat._id);
  }

  Floor.update(floorId, {
    gridRows: payload.gridRows,
    gridCols: payload.gridCols,
    layout: payload.layout || floor.layout,
  });

  return { ...result, seats: Seat.listByFloor(floorId), floor: Floor.findById(floorId) };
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

