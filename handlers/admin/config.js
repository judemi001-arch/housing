const { sendJson, readJson, requireMethod, handleError, HttpError } = require('../../api/_lib/http');
const { requireAdmin, requireCsrf } = require('../../api/_lib/auth');
const { loadAdminConfig, saveAdminConfig } = require('../../api/_lib/config');

module.exports = async (req, res) => {
  if (!['GET', 'PUT'].includes(req.method)) {
    sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, PUT' });
    return;
  }
  try {
    const context = await requireAdmin(req, res);
    if (!context) return;
    if (req.method === 'PUT' && !requireCsrf(req, res, context)) return;
    if (req.method === 'GET') {
      sendJson(res, 200, await loadAdminConfig());
      return;
    }
    const body = await readJson(req, 3500000);
    const config = body.config && typeof body.config === 'object' && !Array.isArray(body.config) ? body.config : body;
    const saved = await saveAdminConfig(config);
    sendJson(res, 200, { ok: true, config: saved });
  } catch (error) { handleError(res, error); }
};
