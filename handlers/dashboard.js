const { sendJson, requireMethod, handleError } = require('../api/_lib/http');
const { requireUser, publicUser } = require('../api/_lib/auth');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const context = await requireUser(req, res);
    if (!context) return;
    const investments = await context.database.listInvestments(context.session.user_id);
    sendJson(res, 200, { user: publicUser(context.session), investments });
  } catch (error) { handleError(res, error); }
};
