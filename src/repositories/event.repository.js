import { Event } from '../models/event.model.js';

export const eventRepository = {
  async create(eventData) {
    const doc = await Event.create(eventData);
    return doc.toObject();
  },

  async findById(id) {
    return Event.findById(id).lean();
  },

  async findAll({ category, city, limit = 20 }) {
    const filter = { status: 'PUBLISHED' };
    if (category) filter.category = category;
    if (city) filter['venue.city'] = new RegExp(`^${city}$`, 'i');

    return Event.find(filter).sort({ eventDate: 1 }).limit(limit).lean();
  },

  async updateById(id, updateData) {
    return Event.findByIdAndUpdate(id, { $set: updateData }, { new: true, runValidators: true }).lean();
  },
};