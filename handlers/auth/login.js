const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../../api/_lib/http');
const { getDatabase } = require('../../api/_lib/database');
const { verifyPassword, randomToken, hashToken, rateSubject } = require('../../api/_lib/security');
const { consumeRateLimit } = require('../../api/_lib/rate-limit');
const { userSessionCookie, publicUser } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const email = String(body.email || '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password || password.length > 200) throw new HttpError(400, 'Enter your email and password.', 'invalid_credentials');
    const limit = { scope: 'user-login', subject: rateSubject('email', email), limit: Number(process.env.RATE_LIMIT_USER_LOGIN || 10), windowMs: 15 * 60 * 1000 };
    const attempt = await consumeRateLimit(database, limit);
    if (!attempt.allowed) {
      res.setHeader('Retry-After', String(attempt.retryAfter));
      throw new HttpError(429, 'Too many sign-in attempts. Please wait and try again.', 'rate_limited');
    }
    const user = await database.getUserByEmail(email);
    if (!user || !await verifyPassword(password, user.password_hash)) throw new HttpError(401, 'Incorrect email or password.', 'invalid_credentials');
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await database.createUserSession({ tokenHash: hashToken(token), userId: user.id, expiresAt });
    res.setHeader('Set-Cookie', userSessionCookie(req, token, 7 * 24 * 60 * 60));
    sendJson(res, 200, { user: publicUser(user) });
  } catch (error) { handleError(res, error); }
};
