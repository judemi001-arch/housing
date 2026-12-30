const { createHash } = require('node:crypto');
const { sendJson, requireMethod, handleError, securityHeaders } = require('../api/_lib/http');
const { loadPublicConfig } = require('../api/_lib/config');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const config = await loadPublicConfig();
    const body = JSON.stringify(config);
    const etag = `"${createHash('sha256').update(body).digest('hex')}"`;
    const cacheControl = 'public, max-age=0, must-revalidate';
    const candidates = String(req.headers['if-none-match'] || '').split(',').map(value => value.trim());
    if (candidates.includes(etag) || candidates.includes('*')) {
      res.statusCode = 304;
      securityHeaders(res);
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', cacheControl);
      res.end();
      return;
    }
    sendJson(res, 200, config, { ETag: etag, 'Cache-Control': cacheControl });
  } catch (error) { handleError(res, error); }
};
