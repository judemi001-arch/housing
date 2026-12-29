const { sendJson, readJson, requireMethod, handleError } = require('../../api/_lib/http');
const { requireAdmin, requireCsrf } = require('../../api/_lib/auth');
const { uploadImage } = require('../../api/_lib/storage');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    const context = await requireAdmin(req, res);
    if (!context) return;
    if (!requireCsrf(req, res, context)) return;
    const body = await readJson(req, 2 * 1024 * 1024);
    const result = await uploadImage(body);
    sendJson(res, 201, { ok: true, ...result });
  } catch (error) { handleError(res, error); }
};
