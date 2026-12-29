const { getDatabase } = require('./database');
const { hashToken } = require('./security');
const { sendJson, originAllowed } = require('./http');

function cookies(req) {
  const result = {};
  String(req.headers.cookie || '').split(';').forEach(part => {
    const index = part.indexOf('=');
    if (index < 0) return;
    try { result[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim()); } catch (error) {}
  });
  return result;
}

function sessionCookie(req, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'http';
  return `housing_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function clearedCookie() {
  return 'housing_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0';
}

async function adminSession(req) {
  const database = await getDatabase();
  if (!database) return { database: null, session: null, tokenHash: null };
  const token = cookies(req).housing_admin;
  if (!token) return { database, session: null, tokenHash: null };
  const tokenHash = hashToken(token);
  const session = await database.getSession(tokenHash);
  return { database, session, tokenHash };
}

async function requireAdmin(req, res) {
  try {
    const context = await adminSession(req);
    if (!context.session) {
      sendJson(res, 401, { error: 'Authentication required.', code: 'authentication_required' });
      return null;
    }
    return context;
  } catch (error) {
    sendJson(res, 503, { error: 'Site storage is temporarily unavailable.', code: 'storage_unavailable' });
    return null;
  }
}

function requireCsrf(req, res, context) {
  if (!originAllowed(req)) {
    sendJson(res, 403, { error: 'Request origin is not allowed.', code: 'origin_not_allowed' });
    return false;
  }
  const supplied = String(req.headers['x-csrf-token'] || '');
  if (!supplied || supplied !== context.session.csrf_token) {
    sendJson(res, 403, { error: 'CSRF token is missing or invalid.', code: 'csrf_failed' });
    return false;
  }
  return true;
}

module.exports = { cookies, sessionCookie, clearedCookie, adminSession, requireAdmin, requireCsrf };
