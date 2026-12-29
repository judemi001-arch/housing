const { sendJson, readJson, requireMethod, clientIp, originAllowed, handleError, HttpError } = require('../api/_lib/http');
const { getDatabase } = require('../api/_lib/database');
const { requestHash, rateSubject } = require('../api/_lib/security');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9._~-]{16,128}$/;

function text(value, max) {
  if (typeof value !== 'string') return '';
  if (value.trim().length > max) throw new HttpError(400, 'A form field is too long. Please check your message.', 'validation_failed');
  return value.trim();
}

function validateInquiry(body) {
  if (body.website) throw new HttpError(400, 'We could not send your message. Please try again.', 'invalid_submission');
  const startedAt = Number(body.formStartedAt);
  if (!Number.isFinite(startedAt) || Date.now() - startedAt < 750 || Date.now() - startedAt > 86400000) {
    throw new HttpError(400, 'We could not send your message. Please refresh the form and try again.', 'invalid_submission');
  }
  const inquiry = {
    name: text(body.name, 120),
    email: text(body.email, 254).toLowerCase(),
    phone: text(body.phone, 40),
    country: text(body.country, 120),
    message: text(body.message, 5000)
  };
  if (!inquiry.name || !EMAIL.test(inquiry.email) || inquiry.message.length < 5) {
    throw new HttpError(400, 'Please complete the required fields and try again.', 'validation_failed');
  }
  if (/https?:\/\//i.test(`${inquiry.name} ${inquiry.phone} ${inquiry.country}`)) {
    throw new HttpError(422, 'We could not send your message. Please try again.', 'spam_detected');
  }
  const urls = inquiry.message.match(/https?:\/\//gi) || [];
  const keywords = ['viagra', 'casino', 'crypto investment', 'backlink', 'seo service', 'weight loss', 'loan approval'];
  const keywordHits = keywords.filter(keyword => inquiry.message.toLowerCase().includes(keyword)).length;
  const words = inquiry.message.toLowerCase().match(/[a-z0-9]+/g) || [];
  const repeated = words.length > 20 && words.every(word => word === words[0]);
  const uppercase = inquiry.message.replace(/[^A-Z]/g, '').length;
  const spamScore = (urls.length > 2 ? 2 : 0) + keywordHits * 2 + (repeated ? 2 : 0) + (uppercase > inquiry.message.length * 0.75 ? 1 : 0);
  if (spamScore >= 3) throw new HttpError(422, 'We could not send your message. Please try again.', 'spam_detected');
  return inquiry;
}

function positiveNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'POST')) return;
  try {
    if (!originAllowed(req)) throw new HttpError(403, 'Request origin is not allowed.', 'origin_not_allowed');
    const key = String(req.headers['idempotency-key'] || '');
    if (!IDEMPOTENCY_KEY.test(key)) throw new HttpError(400, 'A valid idempotency key is required.', 'invalid_idempotency_key');
    const body = await readJson(req, 64 * 1024);
    const inquiry = validateInquiry(body);
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Inquiries are temporarily unavailable.', 'storage_unavailable');
    const hash = requestHash(inquiry);
    const hour = 60 * 60 * 1000;
    const limits = [
      { scope: 'inquiry-ip', subject: rateSubject('ip', clientIp(req)), limit: positiveNumber(process.env.RATE_LIMIT_INQUIRY_IP, 8), windowMs: hour },
      { scope: 'inquiry-email', subject: rateSubject('email', inquiry.email), limit: positiveNumber(process.env.RATE_LIMIT_INQUIRY_EMAIL, 3), windowMs: hour }
    ];
    const result = await database.submitInquiry({ key, requestHash: hash, inquiry, limits });
    if (result.conflict) throw new HttpError(409, 'This submission key was already used for different content.', 'idempotency_conflict');
    if (result.rateLimited) {
      res.setHeader('Retry-After', String(result.retryAfter));
      throw new HttpError(429, 'Too many inquiries. Please wait and try again.', 'rate_limited');
    }
    sendJson(res, result.status || 201, result.body || { ok: true }, result.replayed ? { 'Idempotency-Replayed': 'true' } : {});
  } catch (error) { handleError(res, error); }
};

module.exports.validateInquiry = validateInquiry;
