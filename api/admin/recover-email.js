const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../_lib/http');
const { getDatabase } = require('../_lib/database');
const { randomToken, hashToken, rateSubject } = require('../_lib/security');
const { consumeRateLimit } = require('../_lib/rate-limit');
const { emailRecoveryConfigured, sendRecoveryEmail } = require('../_lib/email');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    if (!emailRecoveryConfigured()) throw new HttpError(503, 'Email recovery is not configured. Use your recovery code instead.', 'email_not_configured');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address.', 'invalid_email');
    const limit = await consumeRateLimit(database, {
      scope: 'recovery-email-ip', subject: rateSubject('ip', clientIp(req)), limit: 3, windowMs: 15 * 60 * 1000
    });
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      throw new HttpError(429, 'Too many recovery requests. Please wait and try again.', 'rate_limited');
    }

    const recoveryEmail = String(await database.getRecoveryEmail() || '').toLowerCase();
    if (email === recoveryEmail) {
      const token = randomToken(32);
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      await database.createRecoveryToken({ tokenHash, email, expiresAt });
      let base = '';
      const configuredBase = String(process.env.PUBLIC_SITE_URL || '').trim();
      const vercelBase = process.env.VERCEL_URL ? `https://${String(process.env.VERCEL_URL).replace(/^https?:\/\//i, '')}` : '';
      for (const candidate of [configuredBase, vercelBase]) {
        try {
          const url = new URL(candidate);
          if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash) {
            base = candidate.replace(/\/+$/, '');
            break;
          }
        } catch (error) {}
      }
      // A request Host header is not trusted for password-reset links in production.
      // Local development can use its own host when no explicit URL is configured.
      if (!base && process.env.NODE_ENV !== 'production') {
        const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
        const protocol = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
        try {
          const url = new URL(`${protocol}://${host}`);
          if (['http:', 'https:'].includes(url.protocol) && url.host === host && !url.username && !url.password) base = `${protocol}://${host}`;
        } catch (error) {}
      }
      if (!base) {
        await database.deleteRecoveryToken(tokenHash);
        throw new HttpError(503, 'The recovery link address is not configured. Set PUBLIC_SITE_URL in Vercel.', 'recovery_url_unconfigured');
      }
      const url = `${base}/#admin/recover/${encodeURIComponent(token)}`;
      try { await sendRecoveryEmail({ to: email, url }); }
      catch (error) {
        await database.deleteRecoveryToken(tokenHash);
        throw error;
      }
    }
    // Do not reveal whether an address is registered.
    sendJson(res, 200, { ok: true });
  } catch (error) {
    // These configuration/delivery errors are intentionally safe to show to the
    // person using the recovery form; internal database errors stay generic.
    if (error instanceof HttpError && ['email_not_configured', 'email_failed', 'recovery_url_unconfigured'].includes(error.code)) {
      sendJson(res, error.status, { error: error.message, code: error.code });
    } else handleError(res, error);
  }
};
