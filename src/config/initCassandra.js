import { cassandraClient } from './databases.js';
import { logger } from '../utils/logger.js';

export async function initCassandraSchema() {
  // 1. Live Stream Chat Messages partitioned by (event_id, day_bucket)
  await cassandraClient.execute(`
    CREATE TABLE IF NOT EXISTS live_chat_messages (
      event_id text,
      day_bucket text,
      created_at timeuuid,
      user_id text,
      user_email text,
      message text,
      PRIMARY KEY ((event_id, day_bucket), created_at)
    ) WITH CLUSTERING ORDER BY (created_at DESC);
  `);

  // 2. High-Volume Stadium Gate Ticket Scan Telemetry
  await cassandraClient.execute(`
    CREATE TABLE IF NOT EXISTS ticket_scan_logs (
      event_id text,
      scanned_at timeuuid,
      order_id text,
      gate_name text,
      scanner_staff_id text,
      status text,
      PRIMARY KEY (event_id, scanned_at)
    ) WITH CLUSTERING ORDER BY (scanned_at DESC);
  `);

  logger.info('✅ Cassandra schema verified (live_chat_messages, ticket_scan_logs)');
}