import { Router } from 'express';
import { eventController } from '../controllers/event.controller.js';
import { requireAuth, restrictTo } from '../middlewares/auth.middleware.js';

export const eventRouter = Router();

// Public browsing endpoints
eventRouter.get('/', eventController.list);
eventRouter.get('/:id', eventController.getOne);

// Protected Organizer/Admin endpoints
eventRouter.post('/', requireAuth, restrictTo('ORGANIZER', 'ADMIN'), eventController.create);
eventRouter.patch('/:id', requireAuth, restrictTo('ORGANIZER', 'ADMIN'), eventController.update);