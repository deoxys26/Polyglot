import mongoose from 'mongoose';

const ticketTierSchema = new mongoose.Schema(
  {
    tierName: { type: String, required: true }, // e.g., "VIP", "General Admission"
    price: { type: Number, required: true, min: 0 },
    totalCapacity: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: {
      type: String,
      required: true,
      enum: ['CONCERT', 'HACKATHON', 'SPORTS', 'CONFERENCE'],
    },
    organizerId: { type: String, required: true, index: true }, // Links to PostgreSQL users.id UUID
    venue: {
      name: { type: String, required: true },
      city: { type: String, required: true },
      address: { type: String, required: true },
    },
    eventDate: { type: Date, required: true },
    ticketTiers: {
      type: [ticketTierSchema],
      validate: [(v) => v.length > 0, 'At least one ticket tier is required'],
    },
    // Flexible polymorphic metadata (setlists for concerts, tracks for hackathons, etc.)
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'CANCELLED'],
      default: 'PUBLISHED',
    },
  },
  { timestamps: true }
);

export const Event = mongoose.model('Event', eventSchema);