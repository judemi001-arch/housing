const { createHash } = require('node:crypto');

const MAX_LEGACY_IMAGE_BYTES = 524288;
const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,([a-z0-9+/=\s]+)$/i;
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);

function parseLegacyImage(value) {
  if (typeof value !== 'string') return null;
  const match = DATA_IMAGE.exec(value);
  if (!match) return null;
  try {
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > MAX_LEGACY_IMAGE_BYTES) return null;
    return { buffer, hash: createHash('sha256').update(value).digest('hex') };
  } catch (error) {
    return null;
  }
}

function externalizeLegacyImages(value, depth = 0) {
  if (depth > 20) return value;
  if (typeof value === 'string') {
    const image = parseLegacyImage(value);
    return image ? `/api/legacy-image?hash=${image.hash}` : value;
  }
  if (Array.isArray(value)) return value.map(item => externalizeLegacyImages(item, depth + 1));
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (!blockedKeys.has(key)) value[key] = externalizeLegacyImages(child, depth + 1);
    }
  }
  return value;
}

function findLegacyImage(value, hash, depth = 0) {
  if (depth > 20) return null;
  if (typeof value === 'string') {
    const image = parseLegacyImage(value);
    return image?.hash === hash ? image : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findLegacyImage(item, hash, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (blockedKeys.has(key)) continue;
      const found = findLegacyImage(child, hash, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

module.exports = { MAX_LEGACY_IMAGE_BYTES, parseLegacyImage, externalizeLegacyImages, findLegacyImage };
