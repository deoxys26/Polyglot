import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';

export function globalErrorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      status: 'fail',
      message: 'Validation failed',
      errors: err.flatten().fieldErrors,
    });
  }

  if (err.isOperational) {
    return res.status(err.statusCode).json({
      status: 'fail',
      message: err.message,
    });
  }

  logger.error({ err }, 'Unhandled server error');
  return res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
}