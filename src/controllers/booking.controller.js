import { z } from 'zod';
import { bookingService } from '../services/booking.service.js';

const bookingSchema = z.object({
  eventId: z.string().min(1),
  tierName: z.string().min(1),
  seatNumber: z.string().min(1), // e.g., "VIP-12"
});

export const bookingController = {
  async reserve(req, res) {
    const validated = bookingSchema.parse(req.body);
    const reservation = await bookingService.reserveSeat({
      userId: req.user.id,
      ...validated,
    });
    res.status(200).json({ status: 'success', data: { reservation } });
  },

  async confirm(req, res) {
    const validated = bookingSchema.parse(req.body);
    const idempotencyKey = req.headers['idempotency-key'];

    const result = await bookingService.confirmBooking({
      userId: req.user.id,
      idempotencyKey,
      ...validated,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      status: 'success',
      idempotentReplay: result.idempotentReplay,
      data: { order: result.order },
    });
  },

  async myOrders(req, res) {
    const orders = await bookingService.getMyOrders(req.user.id);
    res.status(200).json({ status: 'success', count: orders.length, data: { orders } });
  },
};