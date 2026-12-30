const { randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');
const { getDatabase } = require('./database');
const { HttpError } = require('./http');
const { isMediaKey, mediaUrl } = require('./media');
const { MAX_IMAGE_BYTES, MAX_IMAGE_LABEL } = require('./upload-limits');

const IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

function detectImage(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { contentType: 'image/jpeg', extension: 'jpg' };
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { contentType: 'image/png', extension: 'png' };
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return { contentType: 'image/webp', extension: 'webp' };
  if (buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString())) return { contentType: 'image/gif', extension: 'gif' };
  return null;
}

async function mediaDatabase() {
  try {
    const database = await getDatabase();
    if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
    return database;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(503, 'Site storage is temporarily unavailable.', 'storage_unavailable');
  }
}

async function uploadImage({ contentType = '', data = '' } = {}) {
  if (typeof data !== 'string' || !data) throw new HttpError(400, 'Choose an image to upload.', 'invalid_image');
  let buffer;
  try { buffer = Buffer.from(data, 'base64'); } catch (error) { throw new HttpError(400, 'The image data is not valid base64.', 'invalid_image'); }
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new HttpError(400, `Images must be between 1 byte and ${MAX_IMAGE_LABEL}.`, 'invalid_image');
  const detected = detectImage(buffer);
  if (!detected) throw new HttpError(400, 'Use a valid JPEG, PNG, WebP, or GIF image.', 'invalid_image');
  const normalizedType = String(contentType || '').toLowerCase() === 'image/jpg' ? 'image/jpeg' : String(contentType || '').toLowerCase();
  if (normalizedType && normalizedType !== detected.contentType) throw new HttpError(400, 'The file type does not match the image data.', 'invalid_image');
  const database = await mediaDatabase();
  const key = `uploads/${Date.now()}-${randomUUID()}.${detected.extension}`;
  try {
    await database.saveMedia({ key, contentType: detected.contentType, data: buffer });
  } catch (error) {
    throw new HttpError(502, 'The image could not be saved to database storage.', 'storage_unavailable');
  }
  return { key, url: mediaUrl(key), contentType: detected.contentType, size: buffer.length };
}

async function readImage(key) {
  if (!isMediaKey(key)) throw new HttpError(400, 'The image key is invalid.', 'invalid_image');
  const database = await mediaDatabase();
  let object;
  try { object = await database.getMedia(key); }
  catch (error) { throw new HttpError(502, 'Image storage is temporarily unavailable.', 'storage_unavailable'); }
  if (!object) throw new HttpError(404, 'Image not found.', 'image_not_found');
  return {
    ContentType: object.contentType,
    ContentLength: object.size,
    Body: Readable.from([object.data])
  };
}

function contentTypeForKey(key) {
  const extension = String(key).split('.').pop().toLowerCase();
  return Object.entries(IMAGE_TYPES).find(([, value]) => value === extension)?.[0] || 'application/octet-stream';
}

module.exports = { MAX_IMAGE_BYTES, IMAGE_TYPES, detectImage, uploadImage, readImage, contentTypeForKey };
