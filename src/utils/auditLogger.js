const AuditLog = require('../models/AuditLog');

const createAuditLog = async ({ admin, actionType, entity, entityId, details, metadata }, io) => {
  try {
    const log = await AuditLog.create({
      admin: admin._id || admin,
      adminName: admin.name || 'System',
      actionType,
      entity,
      entityId,
      details,
      metadata,
    });

    // Emit real-time event
    if (io) {
      io.emit('audit_logged', {
        actionType: log.actionType,
        adminName: log.adminName,
        entity: log.entity,
        details: log.details,
        createdAt: log.createdAt,
      });
    }

    return log;
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
};

module.exports = createAuditLog;
