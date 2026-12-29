const { requireMethod, handleError, securityHeaders, HttpError } = require('../api/_lib/http');
const { readImage, contentTypeForKey, IMAGE_TYPES } = require('../api/_lib/storage');

module.exports = async (req, res) => {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    let url;
    try { url = new URL(String(req.url || '/'), 'http://local'); } catch (error) { url = new URL('/', 'http://local'); }
    const key = String(req.query?.key || url.searchParams.get('key') || '');
    const object = await readImage(key);
    const contentType = Object.keys(IMAGE_TYPES).includes(object.ContentType) ? object.ContentType : contentTypeForKey(key);
    if (!Object.keys(IMAGE_TYPES).includes(contentType)) throw new HttpError(404, 'Image not found.', 'image_not_found');
    res.statusCode = 200;
    securityHeaders(res);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Disposition', 'inline');
    if (object.ContentLength) res.setHeader('Content-Length', String(object.ContentLength));
    object.Body.on('error', () => res.destroy());
    object.Body.pipe(res);
  } catch (error) { handleError(res, error); }
};
