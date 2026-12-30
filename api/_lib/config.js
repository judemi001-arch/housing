const fs = require('node:fs');
const path = require('node:path');
const { getDatabase } = require('./database');
const { HttpError } = require('./http');
const { safeExternalUrl, safeImageUrl, safeMapUrl } = require('./security');
const { mediaKeyFromUrl, mediaUrl } = require('./media');
const { MAX_IMAGE_BYTES } = require('./upload-limits');
const { externalizeLegacyImages, legacyImageValues } = require('./legacy-media');

const defaults = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'site-defaults.json'), 'utf8'));
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function isObject(value) { return value && typeof value === 'object' && !Array.isArray(value); }

function merge(base, override, depth = 0, maxStringLength = 1000000) {
  if (depth > 20) throw new HttpError(400, 'Configuration is nested too deeply.', 'invalid_config');
  if (Array.isArray(override)) {
    return override.map((item, index) => {
      const baseItem = Array.isArray(base) && isObject(base[index]) ? base[index] : {};
      return isObject(item) ? merge(isObject(baseItem) ? baseItem : {}, item, depth + 1, maxStringLength) : item;
    });
  }
  if (!isObject(override)) return isObject(base) ? clone(base) : override;
  const result = isObject(base) ? clone(base) : {};
  for (const [key, value] of Object.entries(override)) {
    if (blockedKeys.has(key)) continue;
    if (typeof value === 'string' && value.length > maxStringLength) throw new HttpError(413, 'Configuration text is too long.', 'invalid_config');
    if (Array.isArray(value)) {
      if (value.length > 300) throw new HttpError(400, 'Configuration list is too long.', 'invalid_config');
      result[key] = merge(Array.isArray(result[key]) ? result[key] : [], value, depth + 1, maxStringLength);
    } else if (isObject(value)) result[key] = merge(isObject(result[key]) ? result[key] : {}, value, depth + 1, maxStringLength);
    else if (['string', 'number', 'boolean'].includes(typeof value) || value === null) result[key] = value;
  }
  return result;
}

function cleanText(value, max = 10000) { return String(value ?? '').slice(0, max); }
function cleanStringArray(value, max = 100) {
  return Array.isArray(value) ? value.filter(item => ['string', 'number'].includes(typeof item)).map(item => cleanText(item, 20000)).slice(0, max) : [];
}
function cleanRoute(value, fallback = '/') {
  const route = String(value || '').trim();
  if (/^\/(?!\/)[^\s\\?#]*$/.test(route) && !route.includes('://')) return route;
  return fallback;
}
function cleanImage(value, legacyImages = new Set()) {
  const image = String(value || '').trim();
  if (legacyImages.has(image)) return image;
  const mediaKey = mediaKeyFromUrl(image);
  if (mediaKey) return mediaUrl(mediaKey);
  if (/^(?:assets\/|\/assets\/)[a-zA-Z0-9._/-]+$/.test(image) && !image.includes('..')) return image;
  return safeImageUrl(image);
}
function cleanUrl(value) {
  const url = String(value || '').trim();
  if (/^#\/[^\s]*$/.test(url)) return url;
  return safeExternalUrl(url);
}

function sanitizeConfig(input, options = {}) {
  const legacyImages = options.legacyImages instanceof Set ? options.legacyImages : new Set();
  const maxStringLength = legacyImages.size ? 5000000 : 1000000;
  const config = merge(defaults, input && typeof input === 'object' ? input : {}, 0, maxStringLength);
  function walk(value, key = '') {
    if (typeof value === 'string') {
      const longText = ['description', 'paragraphs', 'bullets', 'details', 'features'].includes(key);
      return cleanText(value, longText ? 20000 : 10000);
    }
    if (Array.isArray(value)) return value.map(item => walk(item, key));
    if (!isObject(value)) return value;
    for (const [childKey, child] of Object.entries(value)) {
      if (blockedKeys.has(childKey)) { delete value[childKey]; continue; }
      if (typeof child === 'string') {
        if (childKey === 'route') value[childKey] = cleanRoute(child);
        else if (childKey === 'url' || childKey === 'embedUrl' || childKey === 'clientPortalUrl') value[childKey] = childKey === 'embedUrl' ? safeMapUrl(child) : cleanUrl(child);
        else if (['image', 'mark', 'logo', 'hero', 'heroImage'].includes(childKey) || (key === 'images' && typeof child === 'string')) value[childKey] = cleanImage(child, legacyImages);
        else if (childKey === 'icon' && !['', 'building', 'portfolio', 'money'].includes(child)) value[childKey] = cleanImage(child, legacyImages);
        else value[childKey] = cleanText(child, childKey === 'description' || childKey === 'paragraphs' ? 20000 : 10000);
      } else value[childKey] = walk(child, childKey);
    }
    return value;
  }
  walk(config);
  if (!isObject(config.brand)) config.brand = clone(defaults.brand);
  if (!isObject(config.seo)) config.seo = clone(defaults.seo);
  if (!isObject(config.home)) config.home = clone(defaults.home);
  if (!isObject(config.contact)) config.contact = clone(defaults.contact);
  if (!isObject(config.theme)) config.theme = clone(defaults.theme);
  config.brand.name = cleanText(config.brand.name, 120) || defaults.brand.name;
  config.brand.tagline = cleanText(config.brand.tagline, 300);
  config.seo.title = cleanText(config.seo.title, 180) || defaults.seo.title;
  config.seo.description = cleanText(config.seo.description, 500);
  config.theme = Object.fromEntries(Object.keys(defaults.theme).map(key => {
    const color = config.theme[key];
    return [key, /^#[0-9a-f]{3,8}$/i.test(String(color || '')) ? color : defaults.theme[key]];
  }));
  if (config.contact?.form?.confirmation === 'Thank you. Your inquiry has been saved in this browser.') {
    config.contact.form.confirmation = 'Thank you. Your inquiry has been received.';
  }
  if (Array.isArray(config.contact?.social)) config.contact.social = config.contact.social.filter(item => item?.label && item?.url);
  if (Array.isArray(config.contact?.locations)) config.contact.locations = config.contact.locations.filter(item => item?.label && item?.url);
  if (Array.isArray(config.partners?.items)) config.partners.items = config.partners.items.filter(item => item?.name && item?.url);
  if (!Array.isArray(config.pages)) config.pages = clone(defaults.pages);
  config.pages = config.pages.map((page, index) => ({
    id: cleanText(page?.id || `page-${index + 1}`, 80), label: cleanText(page?.label || 'Page', 100),
    route: cleanRoute(page?.route, defaults.pages[index]?.route || '/'),
    visible: page?.visible !== false, nav: Boolean(page?.nav), footer: Boolean(page?.footer),
    eyebrow: cleanText(page?.eyebrow || '', 200), title: cleanText(page?.title || '', 240),
    description: cleanText(page?.description || '', 1000), paragraphs: cleanStringArray(page?.paragraphs),
    ctaLabel: cleanText(page?.ctaLabel || '', 120), ctaUrl: cleanUrl(page?.ctaUrl || '')
  }));
  config.admin = {
    maxImageBytes: MAX_IMAGE_BYTES,
    maxConfigBytes: Math.min(4000000, Math.max(100000, Number(config.admin?.maxConfigBytes) || 3500000))
  };
  return config;
}

function publicConfigData(config) {
  const result = clone(config);
  delete result.admin;
  return result;
}

function publicConfig(config) {
  return externalizeLegacyImages(publicConfigData(config));
}

function sanitizeSavedConfig(saved) {
  return saved ? sanitizeConfig(saved, { legacyImages: legacyImageValues(saved) }) : sanitizeConfig({});
}

async function loadPublicConfig() {
  try {
    const database = await getDatabase();
    if (!database) return publicConfig(clone(defaults));
    const saved = await database.getConfig();
    return publicConfig(saved ? sanitizeSavedConfig(saved) : clone(defaults));
  } catch (error) {
    return publicConfig(clone(defaults));
  }
}

async function loadAdminConfig() {
  const database = await getDatabase();
  if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
  const saved = await database.getConfig();
  return sanitizeSavedConfig(saved);
}

function validatePageRoutes(config) {
  const ids = new Set();
  const routes = new Set();
  for (const page of config.pages || []) {
    const id = String(page.id || '');
    const route = String(page.route || '');
    if (!id || ids.has(id)) throw new HttpError(400, 'Every page must have a unique stable ID.', 'invalid_page');
    if (!route || routes.has(route)) throw new HttpError(400, `Page routes must be unique. “${route}” is already in use.`, 'invalid_page');
    if (['/login', '/register', '/profile', '/admin'].includes(route) || route.startsWith('/admin/')) {
      throw new HttpError(400, `The route “${route}” is reserved for an account or administration page.`, 'invalid_page');
    }
    if (route === '/dashboard' && id !== 'dashboard') throw new HttpError(400, 'The dashboard route is reserved for the client dashboard page.', 'invalid_page');
    ids.add(id);
    routes.add(route);
  }
}

async function saveAdminConfig(input) {
  const database = await getDatabase();
  if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
  const saved = await database.getConfig();
  const config = sanitizeConfig(input, { legacyImages: legacyImageValues(saved || {}) });
  validatePageRoutes(config);
  await database.saveConfig(config);
  return config;
}

module.exports = { defaults, clone, sanitizeConfig, sanitizeSavedConfig, validatePageRoutes, publicConfigData, publicConfig, loadPublicConfig, loadAdminConfig, saveAdminConfig };
