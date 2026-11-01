import mongoose from 'mongoose';

const userAgendaItemSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    subEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubEvent',
      required: true,
      index: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Unique compound index: each user can only add a subEvent once to their agenda
userAgendaItemSchema.index({ user: 1, subEvent: 1 }, { unique: true });

const UserAgendaItem = mongoose.model('UserAgendaItem', userAgendaItemSchema);
export default UserAgendaItem;

