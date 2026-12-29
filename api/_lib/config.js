const fs = require('node:fs');
const path = require('node:path');
const { getDatabase } = require('./database');
const { HttpError } = require('./http');
const { safeExternalUrl, safeImageUrl, safeMapUrl } = require('./security');

const defaults = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'site-defaults.json'), 'utf8'));
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function merge(base, override, depth = 0) {
  if (depth > 20) throw new HttpError(400, 'Configuration is nested too deeply.', 'invalid_config');
  const result = clone(base);
  if (!isObject(override)) return result;
  for (const [key, value] of Object.entries(override)) {
    if (blockedKeys.has(key)) continue;
    if (typeof value === 'string' && value.length > 1000000) throw new HttpError(413, 'Configuration text is too long.', 'invalid_config');
    if (Array.isArray(value)) {
      if (value.length > 200) throw new HttpError(400, 'Configuration list is too long.', 'invalid_config');
      result[key] = value.map(item => item && typeof item === 'object' ? merge(isObject(item) ? {} : [], item, depth + 1) : item);
    } else if (isObject(value)) {
      result[key] = merge(isObject(result[key]) ? result[key] : {}, value, depth + 1);
    } else if (['string', 'number', 'boolean'].includes(typeof value) || value === null) {
      result[key] = value;
    }
  }
  return result;
}

function cleanText(value, max = 10000) {
  return String(value ?? '').slice(0, max);
}

function sanitizeConfig(input) {
  const config = merge(defaults, input);
  for (const key of ['brand', 'seo', 'theme', 'home', 'about', 'contact', 'map', 'legal', 'notFound', 'admin']) {
    if (!isObject(config[key])) config[key] = clone(defaults[key]);
  }
  for (const key of ['privacy', 'terms']) if (!isObject(config.legal[key])) config.legal[key] = clone(defaults.legal[key]);
  if (!isObject(config.contact.form)) config.contact.form = clone(defaults.contact.form);
  config.theme = Object.fromEntries(Object.entries(defaults.theme).map(([key, value]) => [key, /^#[0-9a-f]{3,8}$/i.test(String(config.theme[key] || '')) ? config.theme[key] : value]));
  config.brand.name = cleanText(config.brand.name, 120) || defaults.brand.name;
  config.brand.legalName = cleanText(config.brand.legalName, 160);
  config.brand.tagline = cleanText(config.brand.tagline, 300);
  config.brand.logo = safeImageUrl(config.brand.logo);
  config.seo.title = cleanText(config.seo.title, 180);
  config.seo.description = cleanText(config.seo.description, 500);
  config.home.heroTitle = cleanText(config.home.heroTitle, 240);
  config.home.heroText = cleanText(config.home.heroText, 2000);
  config.home.heroImage = safeImageUrl(config.home.heroImage);
  config.home.introTitle = cleanText(config.home.introTitle, 240);
  config.home.introText = cleanText(config.home.introText, 5000);
  config.home.propertiesTitle = cleanText(config.home.propertiesTitle, 160);
  config.home.statsTitle = cleanText(config.home.statsTitle, 160);
  config.home.statsNote = cleanText(config.home.statsNote, 1000);
  config.home.emptyProperties = cleanText(config.home.emptyProperties, 300);
  config.home.emptyState = cleanText(config.home.emptyState, 300);
  config.home.stats = (Array.isArray(config.home.stats) ? config.home.stats : []).map(stat => ({
    label: cleanText(stat?.label, 160), value: cleanText(stat?.value, 160),
    description: cleanText(stat?.description, 1000), footnote: cleanText(stat?.footnote, 1000)
  }));
  config.properties = (Array.isArray(config.properties) ? config.properties : []).map((property, index) => ({
    id: cleanText(property?.id || `property-${index + 1}`, 120),
    name: cleanText(property?.name, 200), location: cleanText(property?.location, 240),
    country: cleanText(property?.country, 120), type: cleanText(property?.type, 120),
    description: cleanText(property?.description, 5000),
    features: (Array.isArray(property?.features) ? property.features : []).map(feature => cleanText(feature, 300)),
    image: safeImageUrl(property?.image), url: safeExternalUrl(property?.url), urlLabel: cleanText(property?.urlLabel, 120)
  }));
  config.about.title = cleanText(config.about.title, 160) || 'About';
  config.about.description = cleanText(config.about.description, 2000);
  config.about.paragraphs = (Array.isArray(config.about.paragraphs) ? config.about.paragraphs : []).map(paragraph => cleanText(paragraph, 10000));
  config.about.emptyMessage = cleanText(config.about.emptyMessage, 300);
  config.contact.title = cleanText(config.contact.title, 160) || 'Contact';
  config.contact.description = cleanText(config.contact.description, 2000);
  config.contact.phone = cleanText(config.contact.phone, 40).replace(/[^0-9+()\s.-]/g, '');
  config.contact.email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(config.contact.email || '')) ? cleanText(config.contact.email, 254) : '';
  for (const [key, value] of Object.entries(defaults.contact.form)) config.contact.form[key] = cleanText(config.contact.form[key], 300) || value;
  config.contact.locations = (Array.isArray(config.contact.locations) ? config.contact.locations : []).map(location => ({
    label: cleanText(location?.label, 160), url: safeExternalUrl(location?.url)
  })).filter(location => location.label && location.url);
  config.contact.social = (Array.isArray(config.contact.social) ? config.contact.social : []).map(link => ({
    label: cleanText(link?.label, 80), url: safeExternalUrl(link?.url), icon: safeImageUrl(link?.icon)
  })).filter(link => link.label && link.url);
  config.map.enabled = config.map.enabled === true;
  config.map.title = cleanText(config.map.title, 160);
  config.map.location = cleanText(config.map.location, 240);
  config.map.embedUrl = safeMapUrl(config.map.embedUrl);
  config.map.emptyMessage = cleanText(config.map.emptyMessage, 300);
  for (const key of ['privacy', 'terms']) {
    config.legal[key].title = cleanText(config.legal[key].title, 160) || defaults.legal[key].title;
    config.legal[key].updated = cleanText(config.legal[key].updated, 120);
    config.legal[key].paragraphs = (Array.isArray(config.legal[key].paragraphs) ? config.legal[key].paragraphs : []).map(paragraph => cleanText(paragraph, 10000));
  }
  config.legal.copyright = cleanText(config.legal.copyright, 240);
  config.legal.disclaimer = cleanText(config.legal.disclaimer, 2000);
  config.legal.emptyMessage = cleanText(config.legal.emptyMessage, 300);
  config.notFound.title = cleanText(config.notFound.title, 160) || 'Page not found';
  config.notFound.text = cleanText(config.notFound.text, 1000);
  config.notFound.linkLabel = cleanText(config.notFound.linkLabel, 120) || 'Back to home';
  if (!Array.isArray(config.pages)) config.pages = clone(defaults.pages);
  config.pages = config.pages.map((page, index) => ({
    id: cleanText(page?.id || `page-${index + 1}`, 80), label: cleanText(page?.label, 100) || 'Page',
    route: cleanText(page?.route, 240).startsWith('/') && !String(page?.route || '').includes('://') ? page.route : defaults.pages[index]?.route || '/',
    visible: page?.visible !== false, nav: Boolean(page?.nav), footer: Boolean(page?.footer)
  }));
  config.admin = {
    maxImageBytes: Math.min(1048576, Math.max(1024, Number(config.admin.maxImageBytes) || defaults.admin.maxImageBytes)),
    maxConfigBytes: Math.min(4000000, Math.max(100000, Number(config.admin.maxConfigBytes) || defaults.admin.maxConfigBytes))
  };
  return config;
}

function publicConfig(config) {
  const result = clone(config);
  delete result.admin;
  return result;
}

async function loadPublicConfig() {
  try {
    const database = await getDatabase();
    if (!database) return clone(defaults);
    const saved = await database.getConfig();
    return publicConfig(saved ? sanitizeConfig(saved) : clone(defaults));
  } catch (error) {
    // The public shell remains available while a database is being configured.
    return publicConfig(clone(defaults));
  }
}

async function loadAdminConfig() {
  const database = await getDatabase();
  if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
  const saved = await database.getConfig();
  return saved ? sanitizeConfig(saved) : clone(defaults);
}

async function saveAdminConfig(input) {
  const database = await getDatabase();
  if (!database) throw new HttpError(503, 'Site storage is not configured.', 'storage_unavailable');
  const config = sanitizeConfig(input);
  await database.saveConfig(config);
  return config;
}

module.exports = { defaults, clone, sanitizeConfig, publicConfig, loadPublicConfig, loadAdminConfig, saveAdminConfig };
