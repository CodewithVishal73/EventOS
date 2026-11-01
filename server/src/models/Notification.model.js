import mongoose from 'mongoose';

const NotificationSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: [
        'announcement',
        'schedule-change',
        'venue-change',
        'cancellation',
        'reminder',
        'urgent',
        'incident-update',
        'assignment',
        'registration',
        'system',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    link: {
      type: {
        type: String,
        enum: ['sub-event', 'place', 'announcement', 'incident', 'schedule', 'custom', 'none'],
        default: 'none',
      },
      id: {
        type: String,
        default: '',
      },
      url: {
        type: String,
        default: '',
      },
    },
    audience: {
      type: {
        type: String,
        enum: [
          'all-registered',
          'college',
          'agenda-subscribers',
          'volunteers',
          'staff',
          'specific-users',
        ],
        default: 'all-registered',
      },
      subEventId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SubEvent',
      },
      userIds: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
    },
    priority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    scheduledAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'sending', 'sent', 'cancelled', 'failed'],
      default: 'draft',
      index: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    source: {
      type: {
        type: String,
        enum: ['manual', 'announcement', 'event-update', 'incident', 'reminder', 'system'],
        default: 'manual',
      },
      id: {
        type: String,
        default: '',
      },
    },
    dedupeKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    stats: {
      recipients: { type: Number, default: 0 },
      deliveredInApp: { type: Number, default: 0 },
      read: { type: Number, default: 0 },
      pushSent: { type: Number, default: 0 },
      pushFailed: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
NotificationSchema.index({ event: 1, createdAt: -1 });
NotificationSchema.index({ status: 1, scheduledAt: 1 });

export default mongoose.model('Notification', NotificationSchema);

