import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMaxRequests * 4,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests from your browser. Please wait a moment and try again.',
  },
});

export const chatRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'You are sending study questions very quickly. Please pause for a few seconds before trying again.',
  },
});
