const routes = require('../handlers/routes');
const { sendJson } = require('./_lib/http');

function requestPath(req) {
  let url;
  try { url = new URL(String(req.url || '/').replace(/^\/+/, '/'), 'http://local'); }
  catch (error) { url = new URL('/', 'http://local'); }
  const pathname = url.pathname;
  const queryPath = req.query?.path || url.searchParams.get('path');
  if ((pathname === '/api/index' || pathname === '/api/index/') && queryPath) {
    const parts = Array.isArray(queryPath) ? queryPath : [queryPath];
    const clean = parts.join('/').replace(/^\/+/, '').replace(/^api\//, '');
    return `/api/${clean}`;
  }
  return pathname;
}

module.exports = async (req, res) => {
  const pathname = requestPath(req);
  const handler = routes[pathname];
  if (!handler) {
    sendJson(res, 404, { error: 'Not found.' });
    return;
  }
  try { await handler(req, res); }
  catch (error) {
    if (!res.headersSent) {
      console.error('Unhandled API error:', error.message);
      sendJson(res, 500, { error: 'The service is temporarily unavailable.' });
    }
  }
};

module.exports.requestPath = requestPath;
