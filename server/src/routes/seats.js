const express = require('express');
const seatController = require('../controllers/seatController');
const validate = require('../middleware/validate');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const {
  seatSchema,
  seatUpdateSchema,
  bulkSeatSchema,
  availabilityQuerySchema,
} = require('../validation');
const { z } = require('zod');

const router = express.Router();
const staff = [requireAuth, requireRole('librarian', 'admin')];

router.get('/', seatController.listSeats);
router.get(
  '/availability',
  optionalAuth,
  validate(availabilityQuerySchema, 'query'),
  seatController.availability
);
router.post('/', ...staff, validate(seatSchema), seatController.createSeat);
router.post('/bulk', ...staff, validate(bulkSeatSchema), seatController.bulkCreateSeats);
router.put('/:id', ...staff, validate(seatUpdateSchema), seatController.updateSeat);
router.patch(
  '/:id/block',
  ...staff,
  validate(z.object({ isBlocked: z.coerce.boolean() })),
  seatController.blockSeat
);
router.delete('/:id', ...staff, seatController.deleteSeat);

module.exports = router;
