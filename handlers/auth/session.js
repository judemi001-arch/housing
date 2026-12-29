const { sendJson, requireMethod, handleError } = require('../../api/_lib/http');
const { userSession, publicUser } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const context = await userSession(req);
    sendJson(res, 200, { user: context.session ? publicUser(context.session) : null });
  } catch (error) { handleError(res, error); }
};
