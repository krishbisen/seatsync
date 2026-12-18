const layoutService = require('../services/layoutService');
const bookingService = require('../services/bookingService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const listSeats = asyncHandler((req, res) =>
  sendOk(res, layoutService.listSeats({ floorId: req.query.floorId, zoneId: req.query.zoneId }))
);

const availability = asyncHandler((req, res) => {
  const result = bookingService.availability({ ...req.query, user: req.user || null });
  return sendOk(res, result);
});

const createSeat = asyncHandler((req, res) => {
  const seat = layoutService.createSeat(req.body);
  audit(req, 'seat.create', seat._id, { label: seat.label });
  return sendOk(res, seat, 201);
});

const bulkCreateSeats = asyncHandler((req, res) => {
  const seats = layoutService.bulkCreateSeats(req.body);
  audit(req, 'seat.bulkCreate', req.body.floorId, { count: seats.length });
  return sendOk(res, seats, 201);
});

const updateSeat = asyncHandler((req, res) => {
  const seat = layoutService.updateSeat(req.params.id, req.body);
  audit(req, 'seat.update', seat._id, req.body);
  return sendOk(res, seat);
});

const blockSeat = asyncHandler((req, res) => {
  const seat = layoutService.setSeatBlocked(req.params.id, req.body.isBlocked);
  audit(req, seat.isBlocked ? 'seat.block' : 'seat.unblock', seat._id);
  return sendOk(res, seat);
});

const deleteSeat = asyncHandler((req, res) => {
  const result = layoutService.deleteSeat(req.params.id);
  audit(req, 'seat.delete', req.params.id);
  return sendOk(res, result);
});

module.exports = {
  listSeats,
  availability,
  createSeat,
  bulkCreateSeats,
  updateSeat,
  blockSeat,
  deleteSeat,
};
