const { sendJson, readJson, requireMethod, handleError } = require('../../api/_lib/http');
const { requireAdmin, requireCsrf } = require('../../api/_lib/auth');
const { uploadImage } = require('../../api/_lib/storage');
const { MAX_MEDIA_REQUEST_BYTES } = require('../../api/_lib/upload-limits');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    const context = await requireAdmin(req, res);
    if (!context) return;
    if (!requireCsrf(req, res, context)) return;
    const body = await readJson(req, MAX_MEDIA_REQUEST_BYTES);
    const result = await uploadImage(body);
    sendJson(res, 201, { ok: true, ...result });
  } catch (error) { handleError(res, error); }
};
