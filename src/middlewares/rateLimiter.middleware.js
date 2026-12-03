import { redis } from '../config/databases.js';
import { AppError } from '../utils/AppError.js';

export function rateLimiter({ prefix, maxRequests, windowSeconds }) {
  return async (req, res, next) => {
    const identifier = req.user?.id || req.ip;
    const key = `ratelimit:${prefix}:${identifier}`;

    const current = await redis.incr(key);
    if (current === 1) {
      await redis.expire(key, windowSeconds);
    }

    const ttl = await redis.ttl(key);
    res.setHeader('X-RateLimit-Limit', maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - current));

    if (current > maxRequests) {
      res.setHeader('Retry-After', ttl);
      return next(new AppError(`Too many requests. Try again in ${ttl}s`, 429));
    }

    next();
  };
}