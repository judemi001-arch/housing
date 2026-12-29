const { sendJson, requireMethod, handleError } = require('../_lib/http');
const { userSession, publicUser } = require('../_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const context = await userSession(req);
    sendJson(res, 200, { user: context.session ? publicUser(context.session) : null });
  } catch (error) { handleError(res, error); }
};
