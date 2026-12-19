const bookingService = require('../services/bookingService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk, sendPage } = require('../utils/response');

const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking({ ...req.body, user: req.user });
  return sendOk(res, booking, 201);
});

const listMine = asyncHandler(async (req, res) =>
  sendOk(res, await bookingService.listMine(req.user._id, { status: req.query.status }))
);

const getBooking = asyncHandler(async (req, res) =>
  sendOk(res, await bookingService.getBooking(req.params.id, req.user))
);

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking({
    bookingId: req.params.id,
    actor: req.user,
    reason: req.body.reason,
  });
  return sendOk(res, booking);
});

const checkIn = asyncHandler(async (req, res) =>
  sendOk(res, await bookingService.checkInBooking({ bookingId: req.params.id, user: req.user }))
);

const extendBooking = asyncHandler(async (req, res) =>
  sendOk(
    res,
    await bookingService.extendBooking({
      bookingId: req.params.id,
      user: req.user,
      newEnd: req.body.end,
      tzOffset: req.body.tzOffset,
    })
  )
);

const adminList = asyncHandler(async (req, res) => {
  const { items, meta } = await bookingService.adminList(req.query);
  return sendPage(res, items, meta);
});

const adminCancel = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking({
    bookingId: req.params.id,
    actor: req.user,
    reason: req.body.reason || 'Cancelled by librarian',
  });
  audit(req, 'booking.cancel', req.params.id, { by: 'staff' });
  return sendOk(res, booking);
});

module.exports = {
  createBooking,
  listMine,
  getBooking,
  cancelBooking,
  checkIn,
  extendBooking,
  adminList,
  adminCancel,
};
