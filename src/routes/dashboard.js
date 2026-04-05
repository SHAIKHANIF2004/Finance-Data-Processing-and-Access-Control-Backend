const express = require('express');
const router = express.Router();
const { getSummary, getForecast, getByCategory, getTrends, getRecent } = require('../controllers/dashboardController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);

router.get('/summary', authorize('analyst', 'admin'), getSummary);
router.get('/forecast', authorize('analyst', 'admin'), getForecast);
router.get('/by-category', authorize('viewer', 'analyst', 'admin'), getByCategory);
router.get('/trends', authorize('viewer', 'analyst', 'admin'), getTrends);
router.get('/recent', authorize('viewer', 'analyst', 'admin'), getRecent);

module.exports = router;
