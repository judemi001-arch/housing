const { sendJson, requireMethod, handleError } = require('../../api/_lib/http');
const { adminSession } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const context = await adminSession(req);
    if (!context.session) {
      sendJson(res, 200, { authenticated: false });
      return;
    }
    sendJson(res, 200, { authenticated: true, csrfToken: context.session.csrf_token, expiresAt: context.session.expires_at });
  } catch (error) { handleError(res, error); }
};
