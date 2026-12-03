import pg from 'pg';
import mongoose from 'mongoose';
import Redis from 'ioredis';
import cassandra from 'cassandra-driver';
import { env } from './env.js';
import { logger } from '../utils/logger.js';
import {initPostgresSchema} from "./initPostgres.js";
import { initCassandraSchema } from './initCassandra.js';
const { Pool } = pg;

// 1. PostgreSQL Connection Pool
export const pgPool = new Pool({
  connectionString: env.POSTGRES_URL,
  max: 20, // Maximum simultaneous connections in the pool
  idleTimeoutMillis: 30000,
});

// 2. Redis Client (lazyConnect lets us control exact startup order)
export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
});

// 3. Apache Cassandra Client
export const cassandraClient = new cassandra.Client({
  contactPoints: env.CASSANDRA_CONTACT_POINTS.split(','),
  localDataCenter: env.CASSANDRA_LOCAL_DC,
});

// Boot all 4 connections and bootstrap Cassandra keyspace
export async function connectAllDatabases() {
  // Verify Postgres
  const pgClient = await pgPool.connect();
  await pgClient.query('SELECT 1');
  pgClient.release();
  logger.info('✅ PostgreSQL connected');
  await initPostgresSchema();

  // Verify MongoDB
  await mongoose.connect(env.MONGO_URI);
  logger.info('✅ MongoDB connected');

  // Verify Redis
  await redis.connect();
  await redis.ping();
  logger.info('✅ Redis connected');

  // Verify Cassandra & ensure our keyspace exists
  await cassandraClient.connect();
  await cassandraClient.execute(`
    CREATE KEYSPACE IF NOT EXISTS ${env.CASSANDRA_KEYSPACE}
    WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};
  `);
  cassandraClient.keyspace = env.CASSANDRA_KEYSPACE;
  logger.info('✅ Cassandra connected');
  await initCassandraSchema();
}

// Cleanly close all 4 connections on server shutdown
export async function closeAllDatabases() {
  await Promise.allSettled([
    pgPool.end(),
    mongoose.disconnect(),
    redis.quit(),
    cassandraClient.shutdown(),
  ]);
  logger.info('🛑 All database connections closed cleanly');
}