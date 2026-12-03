import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { connectAllDatabases, closeAllDatabases } from './config/databases.js';
import { app } from './app.js';

let server;

async function bootstrap() {
  try {
    await connectAllDatabases();

    server = app.listen(env.PORT, () => {
      logger.info(` PulseStream running on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    logger.fatal({ err }, ' Failed to start server');
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.warn(`Received ${signal}. Starting graceful shutdown...`);
  if (server) {
    server.close(async () => {
      await closeAllDatabases();
      process.exit(0);
    });
  } else {
    await closeAllDatabases();
    process.exit(0);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

bootstrap();