const { requireMethod, handleError, securityHeaders, sendJson, HttpError } = require('../api/_lib/http');
const { getDatabase } = require('../api/_lib/database');
const { findLegacyImage } = require('../api/_lib/legacy-media');
const { publicConfigData, sanitizeSavedConfig } = require('../api/_lib/config');
const { detectImage } = require('../api/_lib/storage');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    let url;
    try { url = new URL(String(req.url || '/'), 'http://local'); } catch (error) { url = new URL('/', 'http://local'); }
    const hash = String(req.query?.hash || url.searchParams.get('hash') || '');
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new HttpError(400, 'The legacy image hash is invalid.', 'invalid_image');
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is temporarily unavailable.', 'storage_unavailable');
    const saved = await database.getConfig();
    const image = saved ? findLegacyImage(publicConfigData(sanitizeSavedConfig(saved)), hash) : null;
    if (!image) throw new HttpError(404, 'Image not found.', 'image_not_found');
    const detected = detectImage(image.buffer);
    if (!detected) throw new HttpError(404, 'Image not found.', 'image_not_found');
    if (process.env.VERCEL_ENV === 'preview' && url.searchParams.get('diagnostic') === '1') {
      sendJson(res, 200, { length: image.buffer.length, contentType: detected.contentType });
      return;
    }
    res.statusCode = 200;
    securityHeaders(res);
    res.setHeader('Content-Type', detected.contentType);
    res.setHeader('Content-Length', String(image.buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', 'inline');
    // Stream binary responses instead of using Vercel's non-streaming payload path.
    res.write(image.buffer);
    res.end();
  } catch (error) { handleError(res, error); }
};
