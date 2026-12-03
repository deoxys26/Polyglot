import { z } from 'zod';
import { authService } from '../services/auth.service.js';

const signupSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['USER', 'ORGANIZER', 'ADMIN']).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const authController = {
  async signup(req, res) {
    const validatedData = signupSchema.parse(req.body);
    const result = await authService.signup(validatedData);
    res.status(201).json({ status: 'success', data: result });
  },

  async login(req, res) {
    const validatedData = loginSchema.parse(req.body);
    const result = await authService.login(validatedData);
    res.status(200).json({ status: 'success', data: result });
  },

  async refresh(req, res) {
    const { refreshToken } = req.body;
    const tokens = await authService.refresh(refreshToken);
    res.status(200).json({ status: 'success', data: tokens });
  },

  async logout(req, res) {
    await authService.logout(req.user.id);
    res.status(200).json({ status: 'success', message: 'Logged out successfully' });
  },

  async me(req, res) {
    res.status(200).json({ status: 'success', data: { user: req.user } });
  },
};