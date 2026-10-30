import mongoose from 'mongoose';

const eventUpdateSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      index: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: false }
);

eventUpdateSchema.index({ event: 1, version: -1 });

const EventUpdate = mongoose.model('EventUpdate', eventUpdateSchema);
export default EventUpdate;

