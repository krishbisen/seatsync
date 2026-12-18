const express = require('express');
const layoutController = require('../controllers/layoutController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { floorSchema, floorUpdateSchema, layoutSchema } = require('../validation');

const router = express.Router();
const staff = [requireAuth, requireRole('librarian', 'admin')];

router.get('/', layoutController.listFloors);
router.post('/', ...staff, validate(floorSchema), layoutController.createFloor);
router.put('/:id', ...staff, validate(floorUpdateSchema), layoutController.updateFloor);
router.delete('/:id', ...staff, layoutController.deleteFloor);
router.put('/:id/layout', ...staff, validate(layoutSchema), layoutController.saveLayout);

module.exports = router;
