const express = require('express');
const accessController = require('../controllers/accessController');
const validate = require('../middleware/validate');
const { requireAuth, requireActive } = require('../middleware/auth');
const { accessRequestSchema } = require('../validation');

const router = express.Router();

router.use(requireAuth);
router.post('/', requireActive, validate(accessRequestSchema), accessController.requestAccess);
router.get('/mine', accessController.listMine);

module.exports = router;
