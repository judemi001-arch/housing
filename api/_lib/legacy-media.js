const { createHash } = require('node:crypto');

// Existing configurations may contain larger inline images than new uploads accept.
const MAX_LEGACY_IMAGE_BYTES = 3 * 1024 * 1024;
const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,([a-z0-9+/=\s]+)$/i;
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);

function decodeLegacyImage(value, maxBytes = MAX_LEGACY_IMAGE_BYTES) {
  if (typeof value !== 'string') return null;
  const match = DATA_IMAGE.exec(value.trim());
  if (!match) return null;
  const encoded = match[2].replace(/\s/g, '');
  if (!encoded || encoded.length > Math.ceil(maxBytes / 3) * 4) return null;
  try {
    const buffer = Buffer.from(encoded, 'base64');
    return buffer.length && buffer.length <= maxBytes ? buffer : null;
  } catch (error) {
    return null;
  }
}

function parseLegacyImage(value, maxBytes = MAX_LEGACY_IMAGE_BYTES) {
  const buffer = decodeLegacyImage(value, maxBytes);
  if (!buffer) return null;
  return { buffer, hash: createHash('sha256').update(value.trim()).digest('hex') };
}

function externalizeLegacyImages(value, depth = 0, maxBytes = MAX_LEGACY_IMAGE_BYTES) {
  if (depth > 20) return value;
  if (typeof value === 'string') {
    const image = parseLegacyImage(value, maxBytes);
    return image ? `/api/legacy-image?hash=${image.hash}` : value;
  }
  if (Array.isArray(value)) return value.map(item => externalizeLegacyImages(item, depth + 1, maxBytes));
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (!blockedKeys.has(key)) value[key] = externalizeLegacyImages(child, depth + 1, maxBytes);
    }
  }
  return value;
}

function legacyImageValues(value, values = new Set(), depth = 0) {
  if (depth > 20) return values;
  if (typeof value === 'string') {
    const text = value.trim();
    if (decodeLegacyImage(text)) values.add(text);
    return values;
  }
  if (Array.isArray(value)) {
    for (const item of value) legacyImageValues(item, values, depth + 1);
    return values;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (!blockedKeys.has(key)) legacyImageValues(child, values, depth + 1);
    }
  }
  return values;
}

function legacyImageIndex(value, images = new Map(), depth = 0, maxBytes = MAX_LEGACY_IMAGE_BYTES) {
  if (depth > 20) return images;
  if (typeof value === 'string') {
    const image = parseLegacyImage(value, maxBytes);
    if (image && !images.has(image.hash)) images.set(image.hash, image);
    return images;
  }
  if (Array.isArray(value)) {
    for (const item of value) legacyImageIndex(item, images, depth + 1, maxBytes);
    return images;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (!blockedKeys.has(key)) legacyImageIndex(child, images, depth + 1, maxBytes);
    }
  }
  return images;
}

function findLegacyImage(value, hash, maxBytes = MAX_LEGACY_IMAGE_BYTES) {
  return legacyImageIndex(value, new Map(), 0, maxBytes).get(hash) || null;
}

module.exports = {
  MAX_LEGACY_IMAGE_BYTES,
  decodeLegacyImage,
  parseLegacyImage,
  externalizeLegacyImages,
  legacyImageValues,
  legacyImageIndex,
  findLegacyImage
};
