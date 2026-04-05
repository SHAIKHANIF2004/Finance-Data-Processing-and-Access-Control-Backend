const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const createAuditLog = require('../utils/auditLogger');

// @desc    Get all users (admin only)
// @route   GET /api/users
exports.getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, role } = req.query;
    const query = {};

    if (role) query.role = role;
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const total = await User.countDocuments(query);
    const totalPages = Math.ceil(total / limitNum);

    const users = await User.find(query)
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      data: { users },
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single user details (admin only)
// @route   GET /api/users/:id
exports.getUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, createdAt: user.createdAt },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update user fields (admin only)
// @route   PUT /api/users/:id
exports.updateUser = async (req, res, next) => {
  try {
    const { role, status } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, error: { message: 'Cannot modify your own account via this endpoint' } });
    }

    const changes = [];
    if (role && ['viewer', 'analyst', 'admin'].includes(role)) {
      changes.push(`role: ${user.role} → ${role}`);
      user.role = role;
    }
    if (status && ['active', 'suspended'].includes(status)) {
      changes.push(`status: ${user.status} → ${status}`);
      user.status = status;
    }

    await user.save();

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'USER_ROLE_CHANGED',
      entity: 'User',
      entityId: user._id,
      details: `Updated ${user.name}: ${changes.join(', ')}`,
      metadata: { role: user.role, status: user.status },
    }, io);

    res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Hard-delete a user (admin only)
// @route   DELETE /api/users/:id
exports.deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, error: { message: 'Cannot delete your own account' } });
    }

    await User.findByIdAndDelete(req.params.id);

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'USER_STATUS_CHANGED',
      entity: 'User',
      entityId: user._id,
      details: `Deleted user ${user.name} (${user.email})`,
      metadata: { deletedUser: user.name },
    }, io);

    res.json({ success: true, data: {} });
  } catch (err) {
    next(err);
  }
};

// @desc    Update user role (admin only)
// @route   PUT /api/users/:id/role
exports.updateRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    const validRoles = ['viewer', 'analyst', 'admin'];

    if (!validRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        error: { message: `Invalid role. Must be one of: ${validRoles.join(', ')}` },
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    // Prevent self-role modification
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Cannot change your own role' },
      });
    }

    const oldRole = user.role;
    user.role = role;
    await user.save();

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'USER_ROLE_CHANGED',
      entity: 'User',
      entityId: user._id,
      details: `Changed role of ${user.name} from '${oldRole}' to '${role}'`,
      metadata: { oldRole, newRole: role, targetUser: user.name },
    }, io);

    res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Toggle user status (admin only)
// @route   PUT /api/users/:id/toggle-status
exports.toggleStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, error: { message: 'User not found' } });
    }

    // Prevent self-suspension
    if (user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        error: { message: 'Cannot change your own status' },
      });
    }

    const oldStatus = user.status;
    user.status = user.status === 'active' ? 'suspended' : 'active';
    await user.save();

    const io = req.app.get('io');
    await createAuditLog({
      admin: req.user,
      actionType: 'USER_STATUS_CHANGED',
      entity: 'User',
      entityId: user._id,
      details: `Changed status of ${user.name} from '${oldStatus}' to '${user.status}'`,
      metadata: { oldStatus, newStatus: user.status, targetUser: user.name },
    }, io);

    res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role, status: user.status },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get audit logs (admin only)
// @route   GET /api/audit
exports.getAuditLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, actionType, entity } = req.query;
    const query = {};

    if (actionType) query.actionType = actionType;
    if (entity) query.entity = entity;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;
    const total = await AuditLog.countDocuments(query);
    const totalPages = Math.ceil(total / limitNum);

    const logs = await AuditLog.find(query)
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);

    res.json({
      success: true,
      data: { logs },
      meta: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNextPage: pageNum < totalPages,
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (err) {
    next(err);
  }
};
