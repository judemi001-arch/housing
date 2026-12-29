const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../../api/_lib/http');
const { getDatabase } = require('../../api/_lib/database');
const { verifyPassword, randomToken, hashToken, rateSubject } = require('../../api/_lib/security');
const { sessionCookie } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password || password.length > 200) throw new HttpError(400, 'Enter a valid password.', 'invalid_credentials');
    const account = await database.getAccount();
    const encoded = account?.password_hash || process.env.ADMIN_PASSWORD_HASH;
    if (!encoded) throw new HttpError(503, 'Administrator access is not configured.', 'admin_not_configured');

    const ipLimit = Number(process.env.RATE_LIMIT_ADMIN_IP || 5);
    const limit = { scope: 'admin-login-ip', subject: rateSubject('ip', clientIp(req)), limit: ipLimit, windowMs: 15 * 60 * 1000 };
    // Login attempts are counted before password verification to slow guessing.
    const attempt = await database.transaction(async query => {
      const now = Date.now();
      const start = new Date(Math.floor(now / limit.windowMs) * limit.windowMs).toISOString();
      const result = await query(
        `INSERT INTO rate_limits (scope, subject, window_start, count) VALUES ($1, $2, $3, 1)
         ON CONFLICT (scope, subject, window_start) DO UPDATE SET count = rate_limits.count + 1
         RETURNING count`, [limit.scope, limit.subject, start]
      );
      return Number(result.rows[0].count);
    });
    if (attempt > ipLimit) {
      res.setHeader('Retry-After', '900');
      throw new HttpError(429, 'Too many sign-in attempts. Please wait and try again.', 'rate_limited');
    }
    if (!await verifyPassword(password, encoded)) throw new HttpError(401, 'Incorrect password.', 'invalid_credentials');

    const token = randomToken(32);
    const csrfToken = randomToken(32);
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
    await database.createSession({ tokenHash: hashToken(token), csrfToken, expiresAt });
    res.setHeader('Set-Cookie', sessionCookie(req, token, 8 * 60 * 60));
    sendJson(res, 200, { ok: true, csrfToken, expiresAt });
  } catch (error) { handleError(res, error); }
};
