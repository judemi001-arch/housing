const { timingSafeEqual } = require('node:crypto');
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

function secureCookie(req) {
  return process.env.NODE_ENV === 'production' && req.headers['x-forwarded-proto'] !== 'http';
}

function sessionCookie(req, token, maxAge) {
  const secure = secureCookie(req);
  return `housing_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function userSessionCookie(req, token, maxAge) {
  const secure = secureCookie(req);
  return `midloch_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function clearedCookie() {
  return 'housing_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0';
}

function clearedUserCookie() {
  return 'midloch_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

async function adminSession(req) {
  const database = await getDatabase();
  if (!database) return { database: null, session: null, tokenHash: null };
  const token = cookies(req).housing_admin;
  if (!token || token.length > 512) return { database, session: null, tokenHash: null };
  const tokenHash = hashToken(token);
  const session = await database.getSession(tokenHash);
  return { database, session, tokenHash };
}

async function userSession(req) {
  const database = await getDatabase();
  if (!database) return { database: null, session: null, tokenHash: null };
  const token = cookies(req).midloch_session;
  if (!token || token.length > 512) return { database, session: null, tokenHash: null };
  const tokenHash = hashToken(token);
  const session = await database.getUserSession(tokenHash);
  return { database, session, tokenHash };
}

function tokenHashMatches(suppliedHash, expectedHash) {
  const expected = String(expectedHash || '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected) || !/^[a-f0-9]{64}$/.test(suppliedHash)) return false;
  try { return timingSafeEqual(Buffer.from(suppliedHash, 'hex'), Buffer.from(expected, 'hex')); } catch (error) { return false; }
}

async function requireAdmin(req, res) {
  try {
    const context = await adminSession(req);
    if (context.session) return context;
    const authorization = String(req.headers.authorization || '');
    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
    const expectedHash = process.env.ADMIN_API_TOKEN_HASH || '';
    if (match && expectedHash) {
      const token = match[1];
      if (token.length <= 512) {
        const tokenHash = hashToken(token);
        if (tokenHashMatches(tokenHash, expectedHash)) return { ...context, apiToken: true, session: { apiToken: true, csrf_token: '' }, tokenHash };
      }
    }
    sendJson(res, 401, { error: 'Authentication required.', code: 'authentication_required' });
    return null;
  } catch (error) {
    sendJson(res, 503, { error: 'Site storage is temporarily unavailable.', code: 'storage_unavailable' });
    return null;
  }
}

async function requireUser(req, res) {
  try {
    const context = await userSession(req);
    if (!context.session) {
      sendJson(res, 401, { error: 'Sign in to continue.', code: 'authentication_required' });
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
  if (context.apiToken || context.session?.apiToken) return true;
  const supplied = String(req.headers['x-csrf-token'] || '');
  if (!supplied || supplied !== context.session.csrf_token) {
    sendJson(res, 403, { error: 'CSRF token is missing or invalid.', code: 'csrf_failed' });
    return false;
  }
  return true;
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    country: user.country || '',
    createdAt: user.created_at || user.createdAt || null
  };
}

module.exports = {
  cookies, sessionCookie, userSessionCookie, clearedCookie, clearedUserCookie,
  adminSession, userSession, requireAdmin, requireUser, requireCsrf, publicUser
};
