const { requireMethod, handleError, securityHeaders, HttpError } = require('../api/_lib/http');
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
    const diagnosticMode = process.env.VERCEL_ENV === 'preview' ? url.searchParams.get('mode') : null;
    if (diagnosticMode === 'text') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain');
      res.end(image.buffer.toString('base64'));
      return;
    }
    if (diagnosticMode === 'empty') {
      res.statusCode = 200;
      res.end('ok');
      return;
    }
    res.statusCode = 200;
    securityHeaders(res);
    res.setHeader('Content-Type', detected.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', 'inline');
    res.end(image.buffer);
  } catch (error) { handleError(res, error); }
};
