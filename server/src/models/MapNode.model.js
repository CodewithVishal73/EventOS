import mongoose from 'mongoose';

export const MAP_NODE_KINDS = ['junction', 'entrance', 'stairs', 'lift', 'ramp', 'door', 'access'];

const mapNodeSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    nodeId: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      lat: {
        type: Number,
        required: true,
        min: -90,
        max: 90,
      },
      lng: {
        type: Number,
        required: true,
        min: -180,
        max: 180,
      },
    },
    level: {
      type: String,
      default: '0',
      trim: true,
    },
    kind: {
      type: String,
      enum: MAP_NODE_KINDS,
      default: 'junction',
    },
    name: {
      type: String,
      default: '',
      trim: true,
    },
    connectorGroup: {
      type: String,
      default: null,
      trim: true,
    },
  },
  { timestamps: true }
);

mapNodeSchema.index({ event: 1, level: 1 });
mapNodeSchema.index({ event: 1, nodeId: 1 });

const MapNode = mongoose.model('MapNode', mapNodeSchema);
export default MapNode;

