import { pgPool } from './databases.js';
import { logger } from '../utils/logger.js';

export async function initPostgresSchema() {
  await pgPool.query(`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ORGANIZER', 'ADMIN')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ticket_inventory (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      event_id VARCHAR(50) NOT NULL,
      tier_name VARCHAR(100) NOT NULL,
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      total_capacity INT NOT NULL CHECK (total_capacity > 0),
      available_seats INT NOT NULL CHECK (available_seats >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (event_id, tier_name)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      event_id VARCHAR(50) NOT NULL,
      tier_name VARCHAR(100) NOT NULL,
      quantity INT NOT NULL CHECK (quantity > 0),
      total_amount NUMERIC(10, 2) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  logger.info(' PostgreSQL schema verified (users, ticket_inventory, orders)');
}