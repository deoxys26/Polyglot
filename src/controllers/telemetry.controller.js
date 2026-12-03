import { z } from 'zod';
import { telemetryService } from '../services/telemetry.service.js';

const chatSchema = z.object({
  message: z.string().min(1).max(500),
});

const scanSchema = z.object({
  orderId: z.string().uuid('Valid order UUID is required'),
  gateName: z.string().min(1).max(50),
  status: z.enum(['ADMITTED', 'REJECTED_DUPLICATE', 'INVALID_TICKET']).default('ADMITTED'),
});

export const telemetryController = {
  async sendChat(req, res) {
    const { message } = chatSchema.parse(req.body);
    const saved = await telemetryService.postChatMessage({
      eventId: req.params.eventId,
      user: req.user,
      message,
    });
    res.status(201).json({ status: 'success', data: { chat: saved } });
  },

  async getChat(req, res) {
    const messages = await telemetryService.fetchChatHistory({
      eventId: req.params.eventId,
      dayBucket: req.query.date,
      limit: Number(req.query.limit) || 50,
    });
    res.status(200).json({ status: 'success', count: messages.length, data: { messages } });
  },

  async scanTicket(req, res) {
    const validated = scanSchema.parse(req.body);
    const log = await telemetryService.recordTicketScan({
      eventId: req.params.eventId,
      scannerStaffId: req.user.id,
      ...validated,
    });
    res.status(201).json({ status: 'success', data: { scan: log } });
  },

  async getScans(req, res) {
    const logs = await telemetryService.fetchScanLogs(req.params.eventId);
    res.status(200).json({ status: 'success', count: logs.length, data: { logs } });
  },
};