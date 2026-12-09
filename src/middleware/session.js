import crypto from 'node:crypto';
import { ensureSession } from '../db/database.js';
import { env } from '../config/env.js';

const COOKIE_NAME = 'scholarai_sid';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sessionMiddleware(req, res, next) {
  let sid = req.cookies?.[COOKIE_NAME];

  if (!sid || !UUID_REGEX.test(sid)) {
    sid = crypto.randomUUID();
    res.cookie(COOKIE_NAME, sid, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.nodeEnv === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    });
  }

  ensureSession(sid);
  req.sessionId = sid;
  next();
}
