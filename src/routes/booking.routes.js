import { Router } from 'express';
import { bookingController } from '../controllers/booking.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';
import { rateLimiter } from '../middlewares/rateLimiter.middleware.js';

export const bookingRouter = Router();

const antiScalperLimiter = rateLimiter({
  prefix: 'booking-scalper',
  maxRequests: 3,
  windowSeconds: 10,
});

bookingRouter.post('/reserve', requireAuth, antiScalperLimiter, bookingController.reserve);
bookingRouter.post('/confirm', requireAuth, bookingController.confirm);
bookingRouter.get('/my-orders', requireAuth, bookingController.myOrders);