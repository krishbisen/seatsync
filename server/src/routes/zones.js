const express = require('express');
const layoutController = require('../controllers/layoutController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { zoneSchema, zoneUpdateSchema } = require('../validation');

const router = express.Router();
const staff = [requireAuth, requireRole('librarian', 'admin')];

router.get('/', layoutController.listZones);
router.post('/', ...staff, validate(zoneSchema), layoutController.createZone);
router.put('/:id', ...staff, validate(zoneUpdateSchema), layoutController.updateZone);
router.delete('/:id', ...staff, layoutController.deleteZone);

module.exports = router;
