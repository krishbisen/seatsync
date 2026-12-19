const express = require('express');

const router = express.Router();

router.use('/auth', require('./auth'));
router.use('/library', require('./library'));
router.use('/floors', require('./floors'));
router.use('/zones', require('./zones'));
router.use('/seats', require('./seats'));
router.use('/bookings', require('./bookings'));
router.use('/access-requests', require('./access'));
router.use('/announcements', require('./announcements'));
router.use('/admin', require('./admin'));

module.exports = router;
