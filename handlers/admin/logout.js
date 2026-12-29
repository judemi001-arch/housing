const { sendJson, requireMethod, handleError } = require('../../api/_lib/http');
const { requireAdmin, requireCsrf, clearedCookie } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    const context = await requireAdmin(req, res);
    if (!context || !requireCsrf(req, res, context)) return;
    await context.database.deleteSession(context.tokenHash);
    res.setHeader('Set-Cookie', clearedCookie());
    sendJson(res, 200, { ok: true });
  } catch (error) { handleError(res, error); }
};
