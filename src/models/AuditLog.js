const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    adminName: {
      type: String,
      required: true,
    },
    actionType: {
      type: String,
      enum: [
        'RECORD_CREATED',
        'RECORD_UPDATED',
        'RECORD_DELETED',
        'RECORD_IMPORTED',
        'USER_ROLE_CHANGED',
        'USER_STATUS_CHANGED',
      ],
      required: true,
    },
    entity: {
      type: String,
      enum: ['FinancialRecord', 'User'],
      required: true,
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
    },
    details: {
      type: String,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actionType: 1 });
auditLogSchema.index({ entity: 1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
