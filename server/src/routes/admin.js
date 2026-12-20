const express = require('express');
const adminController = require('../controllers/adminController');
const bookingController = require('../controllers/bookingController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const requireRole = require('../middleware/role');
const { suspendSchema, cancelSchema, accessDecisionSchema, announcementSchema, announcementUpdateSchema } = require('../validation');
const accessController = require('../controllers/accessController');
const announcementController = require('../controllers/announcementController');

const router = express.Router();

router.use(requireAuth, requireRole('librarian', 'admin'));

router.get('/stats', adminController.stats);
router.get('/reports', adminController.reports);
router.get('/bookings', bookingController.adminList);
router.post('/bookings/:id/cancel', validate(cancelSchema), bookingController.adminCancel);
router.get('/members', adminController.members);
router.post('/members/:id/suspend', validate(suspendSchema), adminController.suspendMember);
router.post('/members/:id/unsuspend', adminController.unsuspendMember);
// Issue (or reset) a student's 4-digit sign-in PIN; the value is returned once.
router.post('/members/:id/pin', adminController.resetPin);
router.get('/audit-logs', adminController.auditLogs);
router.get('/access-requests', accessController.adminList);
router.patch(
  '/access-requests/:id',
  validate(accessDecisionSchema),
  accessController.decide
);

router.get('/announcements', announcementController.adminList);
// Canned notices the librarian can load into the composer and edit before publishing.
router.get('/announcement-suggestions', announcementController.listSuggestions);
router.post('/announcements', validate(announcementSchema), announcementController.create);
router.put(
  '/announcements/:id',
  validate(announcementUpdateSchema),
  announcementController.update
);
router.delete('/announcements/:id', announcementController.remove);

module.exports = router;
