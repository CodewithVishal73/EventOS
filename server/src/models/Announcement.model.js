import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    kind: {
      type: String,
      enum: ['info', 'schedule-change', 'venue-change', 'cancellation', 'urgent'],
      default: 'info',
    },
    relatedSubEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SubEvent',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    pinned: {
      type: Boolean,
      default: false,
      index: true,
    },
    published: {
      type: Boolean,
      default: true,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ event: 1, pinned: -1, publishedAt: -1 });

const Announcement = mongoose.model('Announcement', announcementSchema);
export default Announcement;

