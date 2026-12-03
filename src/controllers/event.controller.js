import { z } from 'zod';
import { eventService } from '../services/event.service.js';

const createEventSchema = z.object({
  title: z.string().min(3).max(150),
  description: z.string().min(10),
  category: z.enum(['CONCERT', 'HACKATHON', 'SPORTS', 'CONFERENCE']),
  venue: z.object({
    name: z.string().min(2),
    city: z.string().min(2),
    address: z.string().min(5),
  }),
  eventDate: z.coerce.date(),
  ticketTiers: z
    .array(
      z.object({
        tierName: z.string().min(1),
        price: z.number().nonnegative(),
        totalCapacity: z.number().int().positive(),
      })
    )
    .min(1),
  metadata: z.record(z.any()).optional(),
});

const updateEventSchema = createEventSchema.partial();

export const eventController = {
  async create(req, res) {
    const validated = createEventSchema.parse(req.body);
    const event = await eventService.createEvent(req.user.id, validated);
    res.status(201).json({ status: 'success', data: { event } });
  },

  async getOne(req, res) {
    const { source, event } = await eventService.getEventById(req.params.id);
    res.setHeader('X-Cache', source === 'REDIS_CACHE' ? 'HIT' : 'MISS');
    res.status(200).json({ status: 'success', source, data: { event } });
  },

  async list(req, res) {
    const events = await eventService.listEvents({
      category: req.query.category,
      city: req.query.city,
    });
    res.status(200).json({ status: 'success', count: events.length, data: { events } });
  },

  async update(req, res) {
    const validated = updateEventSchema.parse(req.body);
    const event = await eventService.updateEvent(req.params.id, req.user, validated);
    res.status(200).json({ status: 'success', data: { event } });
  },
};