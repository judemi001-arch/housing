class HttpError extends Error {
  constructor(status, message, code = 'request_error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function sendJson(res, status, payload, headers = {}) {
  if (res.headersSent) return;
  securityHeaders(res);
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  Object.entries(headers).forEach(([key, value]) => res.setHeader(key, value));
  res.end(body);
}

function readJson(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) {
      settled = true;
      reject(new HttpError(413, 'Request body is too large.', 'payload_too_large'));
      req.resume();
      return;
    }
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        reject(new HttpError(413, 'Request body is too large.', 'payload_too_large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        const value = text ? JSON.parse(text) : {};
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          throw new HttpError(400, 'Request body must be a JSON object.', 'invalid_json');
        }
        resolve(value);
      } catch (error) {
        reject(error instanceof HttpError ? error : new HttpError(400, 'Invalid JSON request body.', 'invalid_json'));
      }
    });
    req.on('error', error => {
      if (!settled) { settled = true; reject(error); }
    });
  });
}

function requireMethod(req, res, method) {
  if (req.method !== method) {
    sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: method });
    return false;
  }
  return true;
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || String(req.headers['x-real-ip'] || '').trim() || req.socket?.remoteAddress || 'unknown';
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let parsed;
  try { parsed = new URL(origin); } catch (error) { return false; }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const configured = String(process.env.ALLOWED_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (configured.includes(origin)) return true;
  if (!host || parsed.host !== host) return false;
  const protocol = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return protocol ? parsed.protocol === `${protocol}:` : ['http:', 'https:'].includes(parsed.protocol);
}

function handleError(res, error) {
  const status = Number(error.status) || 500;
  if (status >= 500) console.error('API request failed:', error.code || error.message);
  const message = (process.env.VERCEL_ENV === 'preview' || error.code === 'storage_unavailable') && error.message
    ? error.message
    : (status >= 500 ? 'The service is temporarily unavailable.' : error.message);
  sendJson(res, status, { error: message, code: error.code || 'request_error' });
}

module.exports = { HttpError, securityHeaders, sendJson, readJson, requireMethod, clientIp, originAllowed, handleError };
