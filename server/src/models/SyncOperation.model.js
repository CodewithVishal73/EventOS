import mongoose from 'mongoose';

const syncOperationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
  // operationId is unique per user (not globally) — see compound index below
  operationId: { type: String, required: true },
  entityType: {
    type: String,
    enum: ['incident', 'schedule', 'zone', 'profile', 'checkin', 'availability', 'agenda'],
    required: true,
  },
  entityId: String,
  action: { type: String, enum: ['create', 'update', 'delete', 'status', 'add', 'remove', 'unknown'], required: true },
  payload: { type: mongoose.Schema.Types.Mixed },
  status: {
    type: String,
    enum: ['pending', 'syncing', 'applied', 'rejected', 'conflict'],
    default: 'pending',
  },
  clientTimestamp: { type: Date, required: true },
  serverTimestamp: { type: Date, default: Date.now },
  error: String,
}, { timestamps: true });

// Idempotency: each user can only have one record per operationId
syncOperationSchema.index({ user: 1, operationId: 1 }, { unique: true });

const SyncOperation = mongoose.model('SyncOperation', syncOperationSchema);
export default SyncOperation;
