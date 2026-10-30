import mongoose from 'mongoose';

const eventDocumentSchema = new mongoose.Schema(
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
    kind: {
      type: String,
      enum: ['brochure', 'rulebook', 'map', 'permission', 'other'],
      default: 'other',
    },
    fileName: {
      type: String,
      required: true,
      maxlength: 255,
    },
    storageKey: {
      type: String,
      required: true,
      unique: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    visibility: {
      type: String,
      enum: ['public', 'registered-only'],
      default: 'public',
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

eventDocumentSchema.index({ event: 1, visibility: 1 });

const EventDocument = mongoose.model('EventDocument', eventDocumentSchema);
export default EventDocument;

