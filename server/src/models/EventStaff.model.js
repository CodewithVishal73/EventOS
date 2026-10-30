import mongoose from 'mongoose';

const eventStaffSchema = new mongoose.Schema(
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
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['owner', 'editor', 'ops', 'volunteer', 'viewer'],
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Each user can have only one staff assignment per event
eventStaffSchema.index({ event: 1, user: 1 }, { unique: true });

const EventStaff = mongoose.model('EventStaff', eventStaffSchema);
export default EventStaff;

