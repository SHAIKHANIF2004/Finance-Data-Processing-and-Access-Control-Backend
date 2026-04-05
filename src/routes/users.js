const express = require('express');
const router = express.Router();
const { getUsers, getUser, updateUser, deleteUser, updateRole, toggleStatus } = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.use(authorize('admin'));

router.get('/', getUsers);

router.route('/:id')
  .get(getUser)
  .put(updateUser)
  .delete(deleteUser);

router.patch('/:id/role', updateRole);
router.patch('/:id/status', toggleStatus);

module.exports = router;
