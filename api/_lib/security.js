const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

async function verifyPassword(password, encoded) {
  try {
    const [algorithm, saltText, hashText] = String(encoded || '').split('$');
    if (algorithm !== 'scrypt' || !saltText || !hashText) return false;
    const salt = Buffer.from(saltText, 'base64url');
    const expected = Buffer.from(hashText, 'base64url');
    const actual = await scrypt(String(password), salt, expected.length, { N: 16384, r: 8, p: 1 });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (error) {
    return false;
  }
}

function safeExternalUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  try {
    const url = new URL(text);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.toString() : '';
  } catch (error) { return ''; }
}

function safeImageUrl(value) {
  const text = String(value || '').trim();
  if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(text)) {
    try {
      const encoded = text.slice(text.indexOf(',') + 1);
      if (Buffer.from(encoded, 'base64').length > 524288) return '';
      return text;
    } catch (error) { return ''; }
  }
  return safeExternalUrl(text);
}

function safeMapUrl(value) {
  try {
    const url = new URL(String(value || ''));
    const hostname = url.hostname.toLowerCase();
    const googleHost = ['google.com', 'www.google.com', 'maps.google.com'].includes(hostname)
      || /^(www\.|maps\.)?google\.(com\.)?[a-z]{2}$/.test(hostname)
      || /^(www\.|maps\.)?google\.[a-z]{2}\.[a-z]{2}$/.test(hostname);
    const mapPath = url.pathname.startsWith('/maps');
    const embed = url.pathname.startsWith('/maps/embed') || url.searchParams.get('output') === 'embed' || Boolean(url.searchParams.get('pb'));
    return url.protocol === 'https:' && googleHost && mapPath && embed ? url.toString() : '';
  } catch (error) { return ''; }
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function requestHash(value) {
  return crypto.createHash('sha256').update(stableStringify(value)).digest('hex');
}

function rateSubject(kind, value) {
  const secret = process.env.RATE_LIMIT_SECRET || process.env.ADMIN_PASSWORD_HASH || 'local-rate-limit';
  return crypto.createHmac('sha256', secret).update(`${kind}:${String(value).toLowerCase()}`).digest('hex');
}

module.exports = { randomToken, hashToken, hashPassword, verifyPassword, safeExternalUrl, safeImageUrl, safeMapUrl, stableStringify, requestHash, rateSubject };
