import cassandra from 'cassandra-driver';
import { cassandraClient } from '../config/databases.js';

function getTodayBucket() {
  return new Date().toISOString().slice(0, 10); // e.g., "2026-12-03"
}

export const telemetryRepository = {
  async insertChatMessage({ eventId, userId, userEmail, message }) {
    const dayBucket = getTodayBucket();
    const createdAt = cassandra.types.TimeUuid.now();

    await cassandraClient.execute(
      `INSERT INTO live_chat_messages (event_id, day_bucket, created_at, user_id, user_email, message)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [eventId, dayBucket, createdAt, userId, userEmail, message],
      { prepare: true }
    );

    return {
      eventId,
      dayBucket,
      messageId: createdAt.toString(),
      timestamp: createdAt.getDate(),
      userId,
      userEmail,
      message,
    };
  },

  async getRecentChatMessages(eventId, dayBucket = getTodayBucket(), limit = 50) {
    const result = await cassandraClient.execute(
      `SELECT event_id, day_bucket, created_at, user_id, user_email, message
       FROM live_chat_messages
       WHERE event_id = ? AND day_bucket = ?
       LIMIT ?`,
      [eventId, dayBucket, limit],
      { prepare: true }
    );

    return result.rows.map((row) => ({
      messageId: row.created_at.toString(),
      timestamp: row.created_at.getDate(),
      userId: row.user_id,
      userEmail: row.user_email,
      message: row.message,
    }));
  },

  async logGateScan({ eventId, orderId, gateName, scannerStaffId, status }) {
    const scannedAt = cassandra.types.TimeUuid.now();

    await cassandraClient.execute(
      `INSERT INTO ticket_scan_logs (event_id, scanned_at, order_id, gate_name, scanner_staff_id, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [eventId, scannedAt, orderId, gateName, scannerStaffId, status],
      { prepare: true }
    );

    return {
      scanId: scannedAt.toString(),
      timestamp: scannedAt.getDate(),
      eventId,
      orderId,
      gateName,
      status,
    };
  },

  async getRecentScans(eventId, limit = 50) {
    const result = await cassandraClient.execute(
      `SELECT scanned_at, order_id, gate_name, scanner_staff_id, status
       FROM ticket_scan_logs
       WHERE event_id = ?
       LIMIT ?`,
      [eventId, limit],
      { prepare: true }
    );

    return result.rows.map((row) => ({
      scanId: row.scanned_at.toString(),
      timestamp: row.scanned_at.getDate(),
      orderId: row.order_id,
      gateName: row.gate_name,
      scannerStaffId: row.scanner_staff_id,
      status: row.status,
    }));
  },
};