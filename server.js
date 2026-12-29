const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const routes = {
  '/api/config': require('./api/config'),
  '/api/health': require('./api/health'),
  '/api/inquiries': require('./api/inquiries'),
  '/api/investments': require('./api/investments'),
  '/api/profile': require('./api/profile'),
  '/api/dashboard': require('./api/dashboard'),
  '/api/auth/register': require('./api/auth/register'),
  '/api/auth/login': require('./api/auth/login'),
  '/api/auth/logout': require('./api/auth/logout'),
  '/api/auth/session': require('./api/auth/session'),
  '/api/admin/login': require('./api/admin/login'),
  '/api/admin/setup': require('./api/admin/setup'),
  '/api/admin/setup-status': require('./api/admin/setup-status'),
  '/api/admin/logout': require('./api/admin/logout'),
  '/api/admin/session': require('./api/admin/session'),
  '/api/admin/config': require('./api/admin/config'),
  '/api/admin/inquiries': require('./api/admin/inquiries')
};
const publicFiles = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'], ['/app.js', 'app.js'],
  ['/styles.css', 'styles.css'], ['/site-defaults.json', 'site-defaults.json'],
  ['/robots.txt', 'robots.txt']
]);
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };

function baseHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}
function notFound(res) {
  baseHeaders(res);
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: 'Not found.' }));
}
function serveStatic(req, res, pathname) {
  let relative = publicFiles.get(pathname);
  if (!relative && pathname.startsWith('/assets/')) relative = pathname.slice(1);
  if (!relative && !path.extname(pathname)) relative = 'index.html';
  if (!relative) return notFound(res);
  const filename = path.resolve(root, relative);
  if (!filename.startsWith(`${root}${path.sep}`) || !fs.existsSync(filename)) return notFound(res);
  const stat = fs.statSync(filename);
  if (!stat.isFile()) return notFound(res);
  baseHeaders(res);
  res.statusCode = 200;
  res.setHeader('Content-Type', contentTypes[path.extname(filename)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-cache');
  fs.createReadStream(filename).pipe(res);
}

function createServer() {
  return http.createServer(async (req, res) => {
    let pathname;
    try { pathname = new URL(String(req.url || '/').replace(/^\/+/, '/'), 'http://local').pathname; }
    catch (error) { pathname = '/'; }
    if (pathname.startsWith('/api/')) {
      const handler = routes[pathname];
      if (!handler) return notFound(res);
      try { await handler(req, res); } catch (error) {
        if (!res.headersSent) {
          console.error('Unhandled API error:', error.message);
          res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ error: 'The service is temporarily unavailable.' }));
        }
      }
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return notFound(res);
    serveStatic(req, res, pathname);
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8000);
  const server = createServer();
  server.listen(port, '0.0.0.0', () => console.log(`Site listening on http://0.0.0.0:${port}`));
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

module.exports = { createServer };
