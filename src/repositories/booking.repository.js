import { pgPool } from '../config/databases.js';
import { AppError } from '../utils/AppError.js';

export const bookingRepository = {
  // Seed initial ticket inventory in Postgres when an event is created in MongoDB
  async seedInventory(eventId, ticketTiers) {
    for (const tier of ticketTiers) {
      await pgPool.query(
        `INSERT INTO ticket_inventory (event_id, tier_name, price, total_capacity, available_seats)
         VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (event_id, tier_name) DO NOTHING`,
        [eventId.toString(), tier.tierName, tier.price, tier.totalCapacity]
      );
    }
  },

  async getInventory(eventId, tierName) {
    const { rows } = await pgPool.query(
      `SELECT id, event_id, tier_name, price, total_capacity, available_seats
       FROM ticket_inventory WHERE event_id = $1 AND tier_name = $2`,
      [eventId, tierName]
    );
    return rows[0] || null;
  },

  // Full ACID Transaction for Ticket Purchase
  async executePurchaseTransaction({ userId, eventId, tierName, quantity }) {
    const client = await pgPool.connect();

    try {
      await client.query('BEGIN');

      // 1. Lock the inventory row so concurrent transactions wait in line
      const invResult = await client.query(
        `SELECT id, price, available_seats
         FROM ticket_inventory
         WHERE event_id = $1 AND tier_name = $2
         FOR UPDATE`,
        [eventId, tierName]
      );

      const inventory = invResult.rows[0];
      if (!inventory) {
        throw new AppError('Ticket tier not found', 404);
      }

      if (inventory.available_seats < quantity) {
        throw new AppError('Not enough tickets available', 409);
      }

      // 2. Deduct available seats
      await client.query(
        `UPDATE ticket_inventory
         SET available_seats = available_seats - $1
         WHERE id = $2`,
        [quantity, inventory.id]
      );

      // 3. Create permanent financial order receipt
      const totalAmount = Number(inventory.price) * quantity;
      const orderResult = await client.query(
        `INSERT INTO orders (user_id, event_id, tier_name, quantity, total_amount)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, event_id, tier_name, quantity, total_amount, status, created_at`,
        [userId, eventId, tierName, quantity, totalAmount]
      );

      await client.query('COMMIT');
      return orderResult.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async findUserOrders(userId) {
    const { rows } = await pgPool.query(
      `SELECT id, event_id, tier_name, quantity, total_amount, status, created_at
       FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    return rows;
  },
};