import mongoose from 'mongoose';

export const MAP_EDGE_KINDS = ['path', 'stairs', 'lift', 'ramp', 'crossing'];

const mapEdgeSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    edgeId: {
      type: String,
      required: true,
      trim: true,
    },
    from: {
      type: String,
      required: true,
      trim: true,
    },
    to: {
      type: String,
      required: true,
      trim: true,
    },
    lengthMeters: {
      type: Number,
      required: true,
      min: 0,
    },
    bidirectional: {
      type: Boolean,
      default: true,
    },
    accessible: {
      type: Boolean,
      default: true,
    },
    kind: {
      type: String,
      enum: MAP_EDGE_KINDS,
      default: 'path',
    },
    indoor: {
      type: Boolean,
      default: false,
    },
    closed: {
      isClosed: { type: Boolean, default: false },
      reason: { type: String, default: '', trim: true },
      until: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

mapEdgeSchema.index({ event: 1, from: 1, to: 1 });

const MapEdge = mongoose.model('MapEdge', mapEdgeSchema);
export default MapEdge;
