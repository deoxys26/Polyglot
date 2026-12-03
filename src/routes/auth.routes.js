import { Router } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { requireAuth, restrictTo } from '../middlewares/auth.middleware.js';
import { rateLimiter } from '../middlewares/rateLimiter.middleware.js';

export const authRouter = Router();

// Strict rate limit: max 5 attempts per 15 minutes on auth endpoints
const strictAuthLimiter = rateLimiter({
  prefix: 'auth',
  maxRequests: 5,
  windowSeconds: 900,
});

authRouter.post('/signup', strictAuthLimiter, authController.signup);
authRouter.post('/login', strictAuthLimiter, authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', requireAuth, authController.logout);
authRouter.get('/me', requireAuth, authController.me);

// Quick RBAC test route for Organizers/Admins
authRouter.get('/organizer-check', requireAuth, restrictTo('ORGANIZER', 'ADMIN'), (req, res) => {
  res.json({ status: 'success', message: `Welcome Organizer ${req.user.email}` });
});