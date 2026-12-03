import { telemetryRepository } from '../repositories/telemetry.repository.js';
import { eventService } from './event.service.js';

export const telemetryService = {
  async postChatMessage({ eventId, user, message }) {
    // Reuses Redis cache to verify event exists without hitting MongoDB on every chat message
    await eventService.getEventById(eventId);

    return telemetryRepository.insertChatMessage({
      eventId,
      userId: user.id,
      userEmail: user.email,
      message,
    });
  },

  async fetchChatHistory({ eventId, dayBucket, limit }) {
    return telemetryRepository.getRecentChatMessages(eventId, dayBucket, limit);
  },

  async recordTicketScan({ eventId, orderId, gateName, scannerStaffId, status }) {
    await eventService.getEventById(eventId);

    return telemetryRepository.logGateScan({
      eventId,
      orderId,
      gateName,
      scannerStaffId,
      status,
    });
  },

  async fetchScanLogs(eventId) {
    return telemetryRepository.getRecentScans(eventId);
  },
};