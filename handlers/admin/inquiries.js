const { sendJson, readJson, requireMethod, handleError, HttpError } = require('../../api/_lib/http');
const { requireAdmin, requireCsrf } = require('../../api/_lib/auth');

module.exports = async (req, res) => {
  if (!['GET', 'PATCH', 'DELETE'].includes(req.method)) {
    sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, PATCH, DELETE' });
    return;
  }
  try {
    const context = await requireAdmin(req, res);
    if (!context || (req.method !== 'GET' && !requireCsrf(req, res, context))) return;
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://local');
      const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 100));
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
      const inquiries = await context.database.listInquiries(limit, offset);
      sendJson(res, 200, { inquiries });
      return;
    }
    const body = await readJson(req, 32 * 1024);
    const id = String(body.id || '');
    if (!/^[a-f0-9-]{36}$/i.test(id)) throw new HttpError(400, 'Invalid inquiry id.', 'invalid_id');
    if (req.method === 'DELETE') {
      const deleted = await context.database.deleteInquiry(id);
      if (!deleted) throw new HttpError(404, 'Inquiry not found.', 'not_found');
      sendJson(res, 200, { ok: true });
      return;
    }
    const status = String(body.status || '');
    if (!['new', 'read', 'archived'].includes(status)) throw new HttpError(400, 'Invalid inquiry status.', 'invalid_status');
    const updated = await context.database.updateInquiryStatus(id, status);
    if (!updated) throw new HttpError(404, 'Inquiry not found.', 'not_found');
    sendJson(res, 200, { ok: true, id, status });
  } catch (error) { handleError(res, error); }
};
