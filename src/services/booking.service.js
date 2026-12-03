import { redis } from '../config/databases.js';
import { bookingRepository } from '../repositories/booking.repository.js';
import { AppError } from '../utils/AppError.js';

const LOCK_TTL_MS = 10 * 60 * 1000; // 10 minutes checkout window
const IDEMPOTENCY_TTL_SEC = 24 * 60 * 60; // 24 hours

export const bookingService = {
  async reserveSeat({ userId, eventId, tierName, seatNumber }) {
    // 1. Check Postgres inventory exists and isn't sold out
    const inventory = await bookingRepository.getInventory(eventId, tierName);
    if (!inventory) {
      throw new AppError('Ticket tier does not exist for this event', 404);
    }
    if (inventory.available_seats < 1) {
      throw new AppError('This ticket tier is completely sold out', 409);
    }

    // 2. Acquire atomic distributed lock in Redis (NX = only if not already locked)
    const lockKey = `lock:seat:${eventId}:${tierName}:${seatNumber}`;
    const acquired = await redis.set(lockKey, userId, 'PX', LOCK_TTL_MS, 'NX');

    if (!acquired) {
      const ttlSeconds = Math.ceil((await redis.pttl(lockKey)) / 1000);
      throw new AppError(
        `Seat ${seatNumber} is currently held by another buyer. Try again in ${ttlSeconds}s`,
        409
      );
    }

    return {
      lockKey,
      eventId,
      tierName,
      seatNumber,
      price: inventory.price,
      expiresInSeconds: LOCK_TTL_MS / 1000,
    };
  },

  async confirmBooking({ userId, eventId, tierName, seatNumber, idempotencyKey }) {
    if (!idempotencyKey) {
      throw new AppError('Idempotency-Key header is required to prevent duplicate charges', 400);
    }

    // 1. Idempotency check: if this exact payment key already succeeded, return cached receipt
    const idemRedisKey = `idem:booking:${userId}:${idempotencyKey}`;
    const previousReceipt = await redis.get(idemRedisKey);
    if (previousReceipt) {
      return {
        idempotentReplay: true,
        order: JSON.parse(previousReceipt),
      };
    }

    // 2. Verify this user actually holds the Redis lock for this seat
    const lockKey = `lock:seat:${eventId}:${tierName}:${seatNumber}`;
    const lockOwner = await redis.get(lockKey);

    if (!lockOwner) {
      throw new AppError('Your seat reservation expired or was never created', 410);
    }
    if (lockOwner !== userId) {
      throw new AppError('This seat is locked by another user', 403);
    }

    // 3. Execute PostgreSQL ACID transaction (deduct inventory + create order)
    const order = await bookingRepository.executePurchaseTransaction({
      userId,
      eventId,
      tierName,
      quantity: 1,
    });

    // 4. Release the Redis lock & save idempotency receipt
    await redis.del(lockKey);
    await redis.set(idemRedisKey, JSON.stringify(order), 'EX', IDEMPOTENCY_TTL_SEC);

    return {
      idempotentReplay: false,
      order,
    };
  },

  async getMyOrders(userId) {
    return bookingRepository.findUserOrders(userId);
  },
};