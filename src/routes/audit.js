const express = require('express');
const router = express.Router();
const { getAuditLogs } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.use(authorize('admin'));

router.get('/', getAuditLogs);

module.exports = router;
