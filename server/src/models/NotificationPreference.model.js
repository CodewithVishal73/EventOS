import mongoose from 'mongoose';

const NotificationPreferenceSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
      index: true,
    },
    categories: {
      type: Map,
      of: Boolean,
      default: () => ({
        announcement: true,
        'schedule-change': true,
        'venue-change': true,
        cancellation: true,
        reminder: true,
        'incident-update': true,
        assignment: true,
        registration: true,
        system: true,
      }),
    },
    quietHours: {
      enabled: {
        type: Boolean,
        default: false,
      },
      from: {
        type: String,
        default: '22:00', // HH:mm format
      },
      to: {
        type: String,
        default: '08:00', // HH:mm format
      },
      tz: {
        type: String,
        default: 'UTC',
      },
    },
    pushEnabled: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

NotificationPreferenceSchema.index({ user: 1, event: 1 }, { unique: true });

export default mongoose.model('NotificationPreference', NotificationPreferenceSchema);

