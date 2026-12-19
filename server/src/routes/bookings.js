const express = require('express');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const { requireAuth, requireActive } = require('../middleware/auth');
const {
  bookingCreateSchema,
  bookingExtendSchema,
  cancelSchema,
} = require('../validation');

const router = express.Router();

router.use(requireAuth);

router.post('/', requireActive, validate(bookingCreateSchema), bookingController.createBooking);
router.get('/mine', bookingController.listMine);
router.get('/:id', bookingController.getBooking);
router.post('/:id/cancel', validate(cancelSchema), bookingController.cancelBooking);
router.post('/:id/check-in', bookingController.checkIn);
router.patch('/:id/extend', requireActive, validate(bookingExtendSchema), bookingController.extendBooking);

module.exports = router;
