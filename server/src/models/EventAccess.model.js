import mongoose from 'mongoose';

const eventAccessSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
      index: true,
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

// Unique compound indexes: prevent duplicate invitations
eventAccessSchema.index(
  { event: 1, user: 1 },
  { unique: true, partialFilterExpression: { user: { $type: 'objectId' } } }
);

eventAccessSchema.index(
  { event: 1, email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } }
);

const EventAccess = mongoose.model('EventAccess', eventAccessSchema);
export default EventAccess;

