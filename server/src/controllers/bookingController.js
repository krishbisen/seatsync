const bookingService = require('../services/bookingService');
const audit = require('../utils/audit');
const asyncHandler = require('../utils/asyncHandler');
const { sendOk, sendPage } = require('../utils/response');

const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBooking({ ...req.body, user: req.user });
  return sendOk(res, booking, 201);
});

const listMine = asyncHandler((req, res) =>
  sendOk(res, bookingService.listMine(req.user._id, { status: req.query.status }))
);

const getBooking = asyncHandler((req, res) =>
  sendOk(res, bookingService.getBooking(req.params.id, req.user))
);

const cancelBooking = asyncHandler((req, res) => {
  const booking = bookingService.cancelBooking({
    bookingId: req.params.id,
    actor: req.user,
    reason: req.body.reason,
  });
  return sendOk(res, booking);
});

const checkIn = asyncHandler((req, res) =>
  sendOk(res, bookingService.checkInBooking({ bookingId: req.params.id, user: req.user }))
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

const adminList = asyncHandler((req, res) => {
  const { items, meta } = bookingService.adminList(req.query);
  return sendPage(res, items, meta);
});

const adminCancel = asyncHandler((req, res) => {
  const booking = bookingService.cancelBooking({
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
