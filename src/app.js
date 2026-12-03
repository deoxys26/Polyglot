import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import mongoose from 'mongoose';
import { pgPool, redis, cassandraClient } from './config/databases.js';
import { rateLimiter } from './middlewares/rateLimiter.middleware.js';
import { authRouter } from './routes/auth.routes.js';
import { globalErrorHandler } from './middlewares/error.middleware.js';
import { eventRouter } from './routes/event.routes.js';
import { bookingRouter } from './routes/booking.routes.js';
import { telemetryRouter } from './routes/telemetry.routes.js';

export const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '16kb' }));

// Global API rate limiter: 100 requests per minute
app.use('/api', rateLimiter({ prefix: 'global', maxRequests: 100, windowSeconds: 60 }));
app.use('/api/v1/events', eventRouter);
app.use('/api/v1/bookings', bookingRouter);
app.use('/api/v1/live', telemetryRouter);
app.get('/health', async (req, res) => {
  const status = {
    postgres: 'down',
    mongodb: 'down',
    redis: 'down',
    cassandra: 'down',
  };

  try {
    await pgPool.query('SELECT 1');
    status.postgres = 'up';
  } catch {}

  if (mongoose.connection.readyState === 1) {
    status.mongodb = 'up';
  }

  try {
    if ((await redis.ping()) === 'PONG') status.redis = 'up';
  } catch {}

  try {
    await cassandraClient.execute('SELECT now() FROM system.local');
    status.cassandra = 'up';
  } catch {}

  const allHealthy = Object.values(status).every((s) => s === 'up');

  return res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'healthy' : 'degraded',
    uptimeSeconds: Math.floor(process.uptime()),
    databases: status,
  });
});

// Phase 2 Routes
app.use('/api/v1/auth', authRouter);

// Centralized Error Handler (must be the last middleware)
app.use(globalErrorHandler);