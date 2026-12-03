import mongoose from 'mongoose';
import { redis } from '../config/databases.js';
import { eventRepository } from '../repositories/event.repository.js';
import { AppError } from '../utils/AppError.js';
import { bookingRepository } from '../repositories/booking.repository.js';

const EVENT_CACHE_TTL = 300; // 5 minutes

export const eventService = {
  async createEvent(organizerId, payload) {
    const event = await eventRepository.create({
      ...payload,
      organizerId,
    });

    // Cross-DB sync: initialize ticket inventory in PostgreSQL
    await bookingRepository.seedInventory(event._id, event.ticketTiers);

    return event;
  },

  async getEventById(eventId) {
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      throw new AppError('Invalid event ID format', 400);
    }

    const cacheKey = `event:${eventId}`;

    // 1. Check Redis Cache first
    const cached = await redis.get(cacheKey);
    if (cached) {
      return {
        source: 'REDIS_CACHE',
        event: JSON.parse(cached),
      };
    }

    // 2. Cache Miss -> Query MongoDB
    const event = await eventRepository.findById(eventId);
    if (!event) {
      throw new AppError('Event not found', 404);
    }

    // 3. Populate Redis Cache with 5-minute TTL
    await redis.set(cacheKey, JSON.stringify(event), 'EX', EVENT_CACHE_TTL);

    return {
      source: 'MONGODB_DB',
      event,
    };
  },

  async listEvents(filters) {
    return eventRepository.findAll(filters);
  },

  async updateEvent(eventId, user, updatePayload) {
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      throw new AppError('Invalid event ID format', 400);
    }

    const existing = await eventRepository.findById(eventId);
    if (!existing) {
      throw new AppError('Event not found', 404);
    }

    // Authorization check: only the event creator or an ADMIN can edit
    if (existing.organizerId !== user.id && user.role !== 'ADMIN') {
      throw new AppError('You can only modify your own events', 403);
    }

    const updated = await eventRepository.updateById(eventId, updatePayload);

    // 4. Cache Invalidation: wipe stale cache immediately
    await redis.del(`event:${eventId}`);

    return updated;
  },
};