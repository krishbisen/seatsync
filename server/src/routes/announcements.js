const express = require('express');
const announcementController = require('../controllers/announcementController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);
router.get('/', announcementController.listActive);

module.exports = router;
