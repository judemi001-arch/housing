const { sendJson, readJson, requireMethod, originAllowed, handleError, HttpError } = require('../api/_lib/http');
const { requireUser, publicUser } = require('../api/_lib/auth');

module.exports = async (req, res) => {
  if (!['PATCH', 'PUT'].includes(req.method)) {
    sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'PATCH, PUT' });
    return;
  }
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const context = await requireUser(req, res);
    if (!context) return;
    const body = await readJson(req, 16 * 1024);
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const country = String(body.country || '').trim();
    if (!name || name.length > 120) throw new HttpError(400, 'Enter your full name.', 'invalid_name');
    if (phone.length > 40 || country.length > 120) throw new HttpError(400, 'Profile details are too long.', 'invalid_profile');
    const user = await context.database.updateUserProfile({ id: context.session.user_id, name, phone, country });
    if (!user) throw new HttpError(404, 'Account not found.', 'account_not_found');
    sendJson(res, 200, { user: publicUser(user) });
  } catch (error) { handleError(res, error); }
};
