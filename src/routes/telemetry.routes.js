import { Router } from 'express';
import { telemetryController } from '../controllers/telemetry.controller.js';
import { requireAuth, restrictTo } from '../middlewares/auth.middleware.js';

export const telemetryRouter = Router();

// Live Stream Chat (any authenticated fan can chat; anyone can read history)
telemetryRouter.post('/:eventId/chat', requireAuth, telemetryController.sendChat);
telemetryRouter.get('/:eventId/chat', telemetryController.getChat);

// Stadium Gate QR Scan Telemetry (Organizers/Staff only)
telemetryRouter.post(
  '/:eventId/scans',
  requireAuth,
  restrictTo('ORGANIZER', 'ADMIN'),
  telemetryController.scanTicket
);
telemetryRouter.get(
  '/:eventId/scans',
  requireAuth,
  restrictTo('ORGANIZER', 'ADMIN'),
  telemetryController.getScans
);