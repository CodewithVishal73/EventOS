import mongoose from 'mongoose';

const organizerInviteSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    college: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      required: true,
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
    },
    eventRole: {
      type: String,
      enum: ['owner', 'editor', 'ops', 'viewer'],
      default: 'editor',
    },
    tokenHash: {
      type: String,
      required: true,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      index: { expires: '30d' },
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

const OrganizerInvite = mongoose.model('OrganizerInvite', organizerInviteSchema);
export default OrganizerInvite;

