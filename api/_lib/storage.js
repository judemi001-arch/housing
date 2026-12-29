const { randomUUID } = require('node:crypto');
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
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

function storageSettings() {
  const bucket = process.env.S3_BUCKET || process.env.AWS_S3_BUCKET || process.env.STORAGE_BUCKET || '';
  if (!bucket) throw new HttpError(503, 'Image storage is not configured. Set S3_BUCKET and the S3 credentials.', 'storage_unavailable');
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.S3_ENDPOINT || '';
  if (endpoint) {
    try {
      const parsed = new URL(endpoint);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol');
    } catch (error) { throw new HttpError(503, 'The S3 endpoint is not configured correctly.', 'storage_unavailable'); }
  }
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID || '';
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || '';
  if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) throw new HttpError(503, 'Both S3 access key and secret key are required.', 'storage_unavailable');
  return {
    bucket,
    endpoint: endpoint || undefined,
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: accessKeyId ? { accessKeyId, secretAccessKey } : undefined
  };
}

function clientFor(settings) {
  return new S3Client({
    region: settings.region,
    endpoint: settings.endpoint,
    forcePathStyle: Boolean(settings.endpoint),
    ...(settings.credentials ? { credentials: settings.credentials } : {})
  });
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
  const settings = storageSettings();
  const key = `uploads/${Date.now()}-${randomUUID()}.${detected.extension}`;
  try {
    await clientFor(settings).send(new PutObjectCommand({
      Bucket: settings.bucket,
      Key: key,
      Body: buffer,
      ContentType: detected.contentType,
      CacheControl: 'public, max-age=31536000, immutable'
    }));
  } catch (error) {
    throw new HttpError(502, 'The image could not be saved to external storage.', 'storage_unavailable');
  }
  return { key, url: mediaUrl(key), contentType: detected.contentType, size: buffer.length };
}

async function readImage(key) {
  if (!isMediaKey(key)) throw new HttpError(400, 'The image key is invalid.', 'invalid_image');
  const settings = storageSettings();
  try {
    const object = await clientFor(settings).send(new GetObjectCommand({ Bucket: settings.bucket, Key: key }));
    if (!object.Body) throw new HttpError(404, 'Image not found.', 'image_not_found');
    return object;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) throw new HttpError(404, 'Image not found.', 'image_not_found');
    throw new HttpError(502, 'Image storage is temporarily unavailable.', 'storage_unavailable');
  }
}

function contentTypeForKey(key) {
  const extension = String(key).split('.').pop().toLowerCase();
  return Object.entries(IMAGE_TYPES).find(([, value]) => value === extension)?.[0] || 'application/octet-stream';
}

module.exports = { MAX_IMAGE_BYTES, IMAGE_TYPES, detectImage, uploadImage, readImage, contentTypeForKey, storageSettings };
