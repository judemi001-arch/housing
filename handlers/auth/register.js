const { randomUUID } = require('node:crypto');
const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../../api/_lib/http');
const { getDatabase } = require('../../api/_lib/database');
const { hashPassword, randomToken, hashToken } = require('../../api/_lib/security');
const { consumeRateLimit } = require('../../api/_lib/rate-limit');
const { userSessionCookie, publicUser } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!name || name.length > 120) throw new HttpError(400, 'Enter your full name.', 'invalid_name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address.', 'invalid_email');
    if (password.length < 12 || password.length > 200) throw new HttpError(400, 'Use a password between 12 and 200 characters.', 'invalid_password');
    const limit = { scope: 'register-ip', subject: clientIp(req), limit: Number(process.env.RATE_LIMIT_REGISTER_IP || 10), windowMs: 60 * 60 * 1000 };
    const attempt = await consumeRateLimit(database, limit);
    if (!attempt.allowed) {
      res.setHeader('Retry-After', String(attempt.retryAfter));
      throw new HttpError(429, 'Too many registration attempts. Please try again later.', 'rate_limited');
    }
    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = await database.createUser({ id: `usr_${randomUUID()}`, email, passwordHash, name });
    } catch (error) {
      if (error && (error.code === '23505' || /UNIQUE constraint failed/i.test(error.message || ''))) {
        throw new HttpError(409, 'An account with that email already exists.', 'email_exists');
      }
      throw error;
    }
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await database.createUserSession({ tokenHash: hashToken(token), userId: user.id, expiresAt });
    res.setHeader('Set-Cookie', userSessionCookie(req, token, 7 * 24 * 60 * 60));
    sendJson(res, 201, { user: publicUser(user) });
  } catch (error) { handleError(res, error); }
};
