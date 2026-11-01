import mongoose from 'mongoose';

const timelineEntrySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    note: { type: String, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
    // Backward compatibility aliases
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    timestamp: { type: Date, default: Date.now },
    override: { type: Boolean, default: false },
    reason: { type: String, default: '' },
  },
  { _id: false }
);

// Synchronize actor/updatedBy and at/timestamp
timelineEntrySchema.pre('validate', function (next) {
  if (this.actor && !this.updatedBy) this.updatedBy = this.actor;
  if (this.updatedBy && !this.actor) this.actor = this.updatedBy;
  if (this.at && !this.timestamp) this.timestamp = this.at;
  if (this.timestamp && !this.at) this.at = this.timestamp;
  next();
});

const incidentSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    zone: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone', default: null },
    zoneName: { type: String, default: '' },
    place: { type: mongoose.Schema.Types.ObjectId, ref: 'Place', default: null },
    location: { type: String, default: '' },
    coordinates: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    type: {
      type: String,
      enum: ['medical', 'crowd', 'access', 'infrastructure', 'lost-found', 'fire', 'security', 'other'],
      default: 'other',
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['reported', 'assigned', 'accepted', 'on-the-way', 'arrived', 'resolved', 'cancelled'],
      default: 'reported',
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['online', 'offline-sync'],
      default: 'online',
    },
    // Priority escalation fields
    escalated: { type: Boolean, default: false },
    escalatedAt: { type: Date, default: null },
    escalatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    escalationReason: { type: String, default: null },

    // Tracking & public ETA
    eta: { type: String, default: null },
    shareVolunteerPhone: { type: Boolean, default: false },

    timeline: [timelineEntrySchema],
    resolvedAt: { type: Date, default: null },
    resolutionNote: { type: String, default: null },
  },
  { timestamps: true }
);

// Indexes
incidentSchema.index({ event: 1, status: 1, priority: 1, createdAt: -1 });
incidentSchema.index({ assignedTo: 1, status: 1 });
incidentSchema.index({ reportedBy: 1, createdAt: -1 });

// Auto push initial timeline entry if none exists
incidentSchema.pre('save', function (next) {
  if (this.isNew && (!this.timeline || this.timeline.length === 0)) {
    const now = this.createdAt || new Date();
    this.timeline.push({
      status: this.status || 'reported',
      note: 'Incident reported',
      actor: this.reportedBy,
      updatedBy: this.reportedBy,
      at: now,
      timestamp: now,
    });
  }
  next();
});

const Incident = mongoose.model('Incident', incidentSchema);
export default Incident;
