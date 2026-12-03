import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { redis } from '../config/databases.js';
import { userRepository } from '../repositories/user.repository.js';
import { AppError } from '../utils/AppError.js';

const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function generateTokens(user) {
  const payload = { sub: user.id, email: user.email, role: user.role };

  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });

  const refreshToken = jwt.sign({ sub: user.id }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
}

export const authService = {
  async signup({ name, email, password, role }) {
    const existing = await userRepository.findByEmail(email);
    if (existing) {
      throw new AppError('Email is already registered', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await userRepository.create({ name, email, passwordHash, role });

    const tokens = generateTokens(user);
    await redis.set(`refresh:${user.id}`, tokens.refreshToken, 'EX', REFRESH_TTL_SECONDS);

    return { user, ...tokens };
  },

  async login({ email, password }) {
    const user = await userRepository.findByEmail(email);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    const tokens = generateTokens(user);
    await redis.set(`refresh:${user.id}`, tokens.refreshToken, 'EX', REFRESH_TTL_SECONDS);

    const { password_hash, ...safeUser } = user;
    return { user: safeUser, ...tokens };
  },

  async refresh(refreshToken) {
    if (!refreshToken) throw new AppError('Refresh token required', 401);

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    // Verify token hasn't been revoked in Redis
    const storedToken = await redis.get(`refresh:${decoded.sub}`);
    if (!storedToken || storedToken !== refreshToken) {
      throw new AppError('Session revoked. Please log in again', 401);
    }

    const user = await userRepository.findById(decoded.sub);
    if (!user) throw new AppError('User no longer exists', 401);

    // Rotate tokens (issue fresh pair and overwrite Redis key)
    const tokens = generateTokens(user);
    await redis.set(`refresh:${user.id}`, tokens.refreshToken, 'EX', REFRESH_TTL_SECONDS);

    return tokens;
  },

  async logout(userId) {
    await redis.del(`refresh:${userId}`);
  },
};