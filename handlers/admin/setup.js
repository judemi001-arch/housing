const { sendJson, readJson, requireMethod, originAllowed, handleError, HttpError } = require('../../api/_lib/http');
const { getDatabase } = require('../../api/_lib/database');
const { hashPassword, hashToken } = require('../../api/_lib/security');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    const body = await readJson(req, 16 * 1024);
    const password = typeof body.password === 'string' ? body.password : '';
    const token = typeof body.token === 'string' ? body.token : '';
    if (password.length < 12 || password.length > 200) throw new HttpError(400, 'Use a password between 12 and 200 characters.', 'invalid_password');
    if (token.length > 512) throw new HttpError(400, 'The setup link is invalid.', 'invalid_setup_token');
    const result = await database.setupAdminPassword({
      tokenHash: token ? hashToken(token) : '',
      newPasswordHash: await hashPassword(password),
      expectedEnvTokenHash: process.env.ADMIN_SETUP_TOKEN_HASH || (process.env.ADMIN_SETUP_TOKEN ? hashToken(process.env.ADMIN_SETUP_TOKEN) : '')
    });
    if (result.error) throw new HttpError(400, 'This setup link is invalid, expired, or already used. Request a new secure setup link.', 'invalid_setup_token');
    sendJson(res, 200, { ok: true, setupRequired: false });
  } catch (error) { handleError(res, error); }
};
