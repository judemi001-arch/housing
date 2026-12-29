const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../_lib/http');
const { getDatabase } = require('../_lib/database');
const { hashPassword, hashToken, rateSubject } = require('../_lib/security');
const { consumeRateLimit } = require('../_lib/rate-limit');

function validSecret(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_-]{15,63}$/.test(value);
}

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 12 || newPassword.length > 200) throw new HttpError(400, 'Choose a new password between 12 and 200 characters.', 'invalid_password');
    const hasCode = typeof body.recoveryCode === 'string' && body.recoveryCode.trim();
    const hasToken = typeof body.token === 'string' && body.token.trim();
    if (Boolean(hasCode) === Boolean(hasToken)) throw new HttpError(400, 'Provide one recovery method.', 'invalid_recovery');
    const secret = hasCode ? body.recoveryCode.trim().toUpperCase() : body.token.trim();
    if (!validSecret(secret)) throw new HttpError(400, 'The recovery value is invalid.', 'invalid_recovery');

    const limit = await consumeRateLimit(database, {
      scope: 'admin-recovery-ip', subject: rateSubject('ip', clientIp(req)), limit: 5, windowMs: 15 * 60 * 1000
    });
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      throw new HttpError(429, 'Too many recovery attempts. Please wait and try again.', 'rate_limited');
    }

    const newPasswordHash = await hashPassword(newPassword);
    const result = hasCode
      ? await database.resetPasswordWithCode({ codeHash: hashToken(secret), newPasswordHash, expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH })
      : await database.resetPasswordWithToken({ tokenHash: hashToken(secret), newPasswordHash });
    if (result.error) throw new HttpError(400, 'This recovery value is invalid, expired, or already used.', 'invalid_recovery');
    sendJson(res, 200, { ok: true });
  } catch (error) { handleError(res, error); }
};

module.exports.validSecret = validSecret;
