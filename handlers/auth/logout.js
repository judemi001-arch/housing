const { sendJson, requireMethod, originAllowed, handleError, HttpError } = require('../../api/_lib/http');
const { userSession, clearedUserCookie } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const context = await userSession(req);
    if (context.session) await context.database.deleteUserSession(context.tokenHash);
    res.setHeader('Set-Cookie', clearedUserCookie());
    sendJson(res, 200, { ok: true });
  } catch (error) { handleError(res, error); }
};
