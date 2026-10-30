import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actor: {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      name: {
        type: String,
        default: 'System',
      },
      role: {
        type: String,
        default: 'system',
      },
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
      index: true,
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      default: '',
    },
    entityId: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    summary: {
      type: String,
      required: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    ip: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    at: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

// Compound indexes for event-scoped and actor-scoped historical audit queries
auditLogSchema.index({ event: 1, at: -1 });
auditLogSchema.index({ 'actor.user': 1, at: -1 });
auditLogSchema.index({ action: 1, at: -1 });

// Strictly enforce Append-Only at the Mongoose middleware level
auditLogSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
    'findOneAndRemove',
    'findByIdAndUpdate',
    'findByIdAndDelete',
    'findByIdAndRemove',
  ],
  function (next) {
    next(new Error('AuditLog is append-only. Modification and deletion are prohibited.'));
  }
);

const AuditLog = mongoose.model('AuditLog', auditLogSchema);
export default AuditLog;

