const express = require('express');
const router = express.Router();
const multer = require('multer');
const {
  getRecords,
  getRecord,
  createRecord,
  updateRecord,
  deleteRecord,
  exportCsv,
  importCsv,
} = require('../controllers/recordController');
const { protect, authorize } = require('../middleware/auth');

const upload = multer({ storage: multer.memoryStorage() });

router.use(protect); // All record routes require auth

router.get('/export', exportCsv);
router.post('/import', authorize('admin'), upload.single('file'), importCsv);

router.route('/')
  .get(getRecords)
  .post(authorize('admin'), createRecord);

router.route('/:id')
  .get(getRecord)
  .put(authorize('admin'), updateRecord)
  .delete(authorize('admin'), deleteRecord);

module.exports = router;
