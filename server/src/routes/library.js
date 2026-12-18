const express = require('express');
const layoutController = require('../controllers/layoutController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { settingsSchema } = require('../validation');

const router = express.Router();

router.get('/', layoutController.getLibrary);
router.put(
  '/',
  requireAuth,
  requireRole('librarian', 'admin'),
  validate(settingsSchema),
  layoutController.updateLibrary
);

module.exports = router;
