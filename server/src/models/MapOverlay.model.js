import mongoose from 'mongoose';

const mapOverlaySchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    level: {
      type: String,
      default: '0',
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    storageKey: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      default: 'image/png',
    },
    originalName: {
      type: String,
      default: '',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    bounds: {
      north: { type: Number, required: true },
      south: { type: Number, required: true },
      east: { type: Number, required: true },
      west: { type: Number, required: true },
    },
    opacity: {
      type: Number,
      default: 0.7,
      min: 0,
      max: 1,
    },
  },
  { timestamps: true }
);

mapOverlaySchema.index({ event: 1, level: 1 });

const MapOverlay = mongoose.model('MapOverlay', mapOverlaySchema);
export default MapOverlay;

