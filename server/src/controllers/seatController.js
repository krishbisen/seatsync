const layoutService = require('../services/layoutService');
const bookingService = require('../services/bookingService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk } = require('../utils/response');

const listSeats = asyncHandler(async (req, res) =>
  sendOk(
    res,
    await layoutService.listSeats({ floorId: req.query.floorId, zoneId: req.query.zoneId })
  )
);

const availability = asyncHandler(async (req, res) => {
  const result = await bookingService.availability({ ...req.query, user: req.user || null });
  return sendOk(res, result);
});

const createSeat = asyncHandler(async (req, res) => {
  const seat = await layoutService.createSeat(req.body);
  audit(req, 'seat.create', seat._id, { label: seat.label });
  return sendOk(res, seat, 201);
});

const bulkCreateSeats = asyncHandler(async (req, res) => {
  const seats = await layoutService.bulkCreateSeats(req.body);
  audit(req, 'seat.bulkCreate', req.body.floorId, { count: seats.length });
  return sendOk(res, seats, 201);
});

const updateSeat = asyncHandler(async (req, res) => {
  const seat = await layoutService.updateSeat(req.params.id, req.body);
  audit(req, 'seat.update', seat._id, req.body);
  return sendOk(res, seat);
});

const blockSeat = asyncHandler(async (req, res) => {
  const seat = await layoutService.setSeatBlocked(req.params.id, req.body.isBlocked);
  audit(req, seat.isBlocked ? 'seat.block' : 'seat.unblock', seat._id);
  return sendOk(res, seat);
});

const deleteSeat = asyncHandler(async (req, res) => {
  const result = await layoutService.deleteSeat(req.params.id);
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
