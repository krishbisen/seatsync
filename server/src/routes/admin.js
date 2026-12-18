const express = require('express');
const adminController = require('../controllers/adminController');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { suspendSchema, cancelSchema } = require('../validation');

const router = express.Router();

router.use(requireAuth, requireRole('librarian', 'admin'));

router.get('/stats', adminController.stats);
router.get('/reports', adminController.reports);
router.get('/bookings', bookingController.adminList);
router.post('/bookings/:id/cancel', validate(cancelSchema), bookingController.adminCancel);
router.get('/members', adminController.members);
router.post('/members/:id/suspend', validate(suspendSchema), adminController.suspendMember);
router.post('/members/:id/unsuspend', adminController.unsuspendMember);
router.get('/audit-logs', adminController.auditLogs);

module.exports = router;
