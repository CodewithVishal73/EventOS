import mongoose from 'mongoose';

const UserNotificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    notification: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Notification',
      required: true,
      index: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    deliveredInApp: {
      type: Boolean,
      default: false,
    },
    push: {
      status: {
        type: String,
        enum: ['none', 'pending', 'sent', 'failed', 'skipped'],
        default: 'none',
      },
      attempts: {
        type: Number,
        default: 0,
      },
      lastError: {
        type: String,
        default: null,
      },
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
  }
);

// Indexes for high performance querying
UserNotificationSchema.index({ user: 1, createdAt: -1 });
UserNotificationSchema.index({ user: 1, readAt: 1 });
UserNotificationSchema.index({ user: 1, notification: 1 }, { unique: true });
UserNotificationSchema.index({ event: 1, readAt: 1 });

export default mongoose.model('UserNotification', UserNotificationSchema);

