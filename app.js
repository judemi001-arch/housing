const siteRoot = document.getElementById('site-root');
const adminRoot = document.getElementById('admin-root');
const toast = document.getElementById('toast');

const state = {
  defaults: null,
  config: null,
  adminDraft: null,
  adminTab: 'site',
  adminCsrf: sessionStorage.getItem('site_admin_csrf') || '',
  inquiries: [],
  inquiriesLoaded: false,
  inquiriesError: '',
  recoveryMode: '',
  toastTimer: null
};

// Keep a complete, safe configuration available even when the JSON file or
// API is unavailable. This is also the last line of defence against a white
// screen caused by an old or incomplete saved configuration.
const FALLBACK_DEFAULTS = {
  brand: { name: 'Housing', legalName: '', tagline: '', logo: '' },
  seo: { title: '', description: '' },
  theme: {
    accent: '#28566b', accentDark: '#173b4b', ink: '#17242b', muted: '#5d6a70',
    paper: '#ffffff', mist: '#f3f6f7', line: '#dce3e6'
  },
  home: {
    heroTitle: 'Property investment opportunities', heroText: 'Explore property opportunities and get in touch with our team.',
    heroImage: '', introTitle: '', introText: '', propertiesTitle: 'Properties', statsTitle: '', statsNote: '',
    stats: [], emptyProperties: 'No properties have been added.', emptyState: 'No content has been added.'
  },
  pages: [
    { id: 'home', label: 'Home', route: '/', visible: true, nav: true, footer: false },
    { id: 'properties', label: 'Properties', route: '/properties', visible: true, nav: true, footer: false },
    { id: 'about', label: 'About', route: '/about', visible: true, nav: true, footer: false },
    { id: 'contact', label: 'Contact', route: '/contact', visible: true, nav: true, footer: false },
    { id: 'privacy', label: 'Privacy', route: '/privacy', visible: true, nav: false, footer: true },
    { id: 'terms', label: 'Terms', route: '/terms', visible: true, nav: false, footer: true }
  ],
  properties: [],
  about: { title: 'About', description: '', paragraphs: [], emptyMessage: 'No about content has been added.' },
  contact: {
    title: 'Contact', description: '', phone: '', email: '', locations: [], social: [],
    form: {
      nameLabel: 'Name', emailLabel: 'Email', phoneLabel: 'Phone (optional)', countryLabel: 'Country (optional)',
      messageLabel: 'Message', submitLabel: 'Send inquiry', confirmation: 'Thank you. Your inquiry has been received.'
    }
  },
  map: { enabled: false, title: '', location: '', embedUrl: '', emptyMessage: 'No map location has been added.' },
  legal: {
    privacy: { title: 'Privacy', updated: '', paragraphs: [] },
    terms: { title: 'Terms', updated: '', paragraphs: [] },
    copyright: '', disclaimer: '', emptyMessage: 'No legal content has been added.'
  },
  notFound: { title: 'Page not found', text: '', linkLabel: 'Back to home' },
  admin: { maxImageBytes: 524288, maxConfigBytes: 3500000 }
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function isObject(value) { return value && typeof value === 'object' && !Array.isArray(value); }
function merge(base, override) {
  const result = clone(base);
  if (!isObject(override)) return result;
  for (const [key, value] of Object.entries(override)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key)) continue;
    if (isObject(value) && isObject(result[key])) result[key] = merge(result[key], value);
    else if (Array.isArray(value)) result[key] = clone(value);
    else if (['string', 'number', 'boolean'].includes(typeof value) || value === null) result[key] = value;
  }
  return result;
}
function normalizeConfig(value, base = FALLBACK_DEFAULTS) {
  const config = merge(base, isObject(value) ? value : {});
  for (const key of ['brand', 'seo', 'theme', 'home', 'about', 'contact', 'map', 'legal', 'notFound', 'admin']) {
    if (!isObject(config[key])) config[key] = clone(FALLBACK_DEFAULTS[key]);
  }
  for (const key of ['pages', 'properties']) {
    if (!Array.isArray(config[key])) config[key] = clone(FALLBACK_DEFAULTS[key]);
  }
  config.pages = config.pages.filter(isObject).map((page, index) => ({
    ...clone(FALLBACK_DEFAULTS.pages[index] || FALLBACK_DEFAULTS.pages[0]),
    ...page,
    route: typeof page.route === 'string' ? page.route : '/'
  }));
  config.properties = config.properties.filter(isObject);
  if (!Array.isArray(config.home.stats)) config.home.stats = [];
  config.home.stats = config.home.stats.filter(isObject);
  if (!isObject(config.contact.form)) config.contact.form = clone(FALLBACK_DEFAULTS.contact.form);
  for (const key of ['locations', 'social']) {
    if (!Array.isArray(config.contact[key])) config.contact[key] = [];
    config.contact[key] = config.contact[key].filter(isObject);
  }
  if (!isObject(config.legal.privacy)) config.legal.privacy = clone(FALLBACK_DEFAULTS.legal.privacy);
  if (!isObject(config.legal.terms)) config.legal.terms = clone(FALLBACK_DEFAULTS.legal.terms);
  for (const key of ['privacy', 'terms']) {
    if (!Array.isArray(config.legal[key].paragraphs)) config.legal[key].paragraphs = [];
  }
  if (!Array.isArray(config.about.paragraphs)) config.about.paragraphs = [];
  return config;
}
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}
function getPath(object, path) { return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object); }
function setPath(object, path, value) {
  const keys = path.split('.');
  let cursor = object;
  keys.slice(0, -1).forEach((key, index) => {
    if (cursor[key] == null) cursor[key] = /^\d+$/.test(keys[index + 1]) ? [] : {};
    cursor = cursor[key];
  });
  cursor[keys[keys.length - 1]] = value;
}
function safeExternal(value) {
  if (!String(value || '').trim()) return '';
  try {
    const url = new URL(String(value || ''), window.location.href);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.toString() : '';
  } catch (error) { return ''; }
}
function safeImage(value) {
  const text = String(value || '');
  if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(text)) return text;
  return safeExternal(text);
}
function safeMap(value) {
  try {
    const url = new URL(String(value || ''));
    const host = url.hostname.toLowerCase();
    const googleHost = ['google.com', 'www.google.com', 'maps.google.com'].includes(host)
      || /^(www\.|maps\.)?google\.(com\.)?[a-z]{2}$/.test(host)
      || /^(www\.|maps\.)?google\.[a-z]{2}\.[a-z]{2}$/.test(host);
    const embed = url.pathname.startsWith('/maps/embed') || url.searchParams.get('output') === 'embed' || Boolean(url.searchParams.get('pb'));
    return url.protocol === 'https:' && googleHost && url.pathname.startsWith('/maps') && embed ? url.toString() : '';
  } catch (error) { return ''; }
}
function safeColor(value) { return /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : ''; }
function newId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...options, headers });
  let data;
  try { data = await response.json(); } catch (error) { data = {}; }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}
function adminApi(path, options = {}) {
  return api(path, { ...options, headers: { ...(options.headers || {}), 'X-CSRF-Token': state.adminCsrf } });
}
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}
function currentRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  if (raw === 'admin' || raw === '/admin') return '/admin';
  return raw.startsWith('/') ? raw : `/${raw}`;
}
function isAdminRoute(route) { return route === '/admin' || route.startsWith('/admin/recover/'); }
function recoveryTokenFromRoute(route) {
  const match = route.match(/^\/admin\/recover\/([^/]+)$/);
  if (!match) return '';
  try { return decodeURIComponent(match[1]); } catch (error) { return ''; }
}
function pageById(id) { return state.config.pages.find(page => page.id === id); }
function visiblePages(key) { return state.config.pages.filter(page => page.visible && page[key]); }
function routeFor(id, fallback) { const page = pageById(id); return page && page.visible ? page.route : fallback; }
function applyTheme() {
  const map = { accent: '--accent', accentDark: '--accent-dark', ink: '--ink', muted: '--muted', paper: '--paper', mist: '--mist', line: '--line' };
  Object.entries(map).forEach(([key, variable]) => {
    const color = safeColor(state.config.theme[key]);
    if (color) document.documentElement.style.setProperty(variable, color);
  });
  const theme = document.querySelector('meta[name="theme-color"]');
  if (theme) theme.content = safeColor(state.config.theme.accentDark) || '#173b4b';
}
function brandMarkup() {
  const logo = safeImage(state.config.brand.logo);
  return `${logo ? `<img class="brand-mark" src="${esc(logo)}" alt="">` : ''}<span class="brand-name">${esc(state.config.brand.name)}</span>`;
}
function imageTag(source, alt, className) {
  const sourceSafe = safeImage(source);
  return sourceSafe ? `<img class="${esc(className)}" src="${esc(sourceSafe)}" alt="${esc(alt)}" loading="lazy" decoding="async">` : `<div class="${esc(className)}-placeholder" role="img" aria-label="${esc(alt)}"></div>`;
}
function renderHeader() {
  const route = currentRoute();
  const links = visiblePages('nav').map(page => `<a href="#${esc(page.route)}" class="${route === page.route ? 'is-active' : ''}" ${route === page.route ? 'aria-current="page"' : ''}>${esc(page.label)}</a>`).join('');
  return `<header class="site-header"><div class="header-inner"><a class="brand" href="#${esc(routeFor('home', '/'))}" aria-label="${esc(state.config.brand.name)} home">${brandMarkup()}</a><button class="menu-toggle" type="button" data-action="toggle-menu" aria-label="Toggle navigation" aria-expanded="false" aria-controls="primary-nav"><span></span><span></span><span></span></button><nav class="primary-nav" id="primary-nav" aria-label="Primary navigation">${links}</nav></div></header>`;
}
function renderFooter() {
  const legal = visiblePages('footer').map(page => `<a href="#${esc(page.route)}">${esc(page.label)}</a>`).join('');
  const locations = state.config.contact.locations.map(location => `<a href="${esc(safeExternal(location.url))}" rel="noopener noreferrer">${esc(location.label)}</a>`).join('');
  const phone = state.config.contact.phone ? `<a href="tel:${esc(state.config.contact.phone.replace(/[^+\d]/g, ''))}">${esc(state.config.contact.phone)}</a>` : '';
  const email = state.config.contact.email ? `<a href="mailto:${esc(state.config.contact.email)}">${esc(state.config.contact.email)}</a>` : '';
  const social = state.config.contact.social.map(link => {
    const icon = safeImage(link.icon);
    return `<a href="${esc(safeExternal(link.url))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(link.label)}">${icon ? `<img src="${esc(icon)}" alt="">` : `<span>${esc(link.label)}</span>`}</a>`;
  }).join('');
  return `<footer class="site-footer"><div class="container"><div class="footer-top"><div class="footer-brand"><a class="brand" href="#${esc(routeFor('home', '/'))}">${brandMarkup()}</a>${state.config.brand.tagline ? `<p>${esc(state.config.brand.tagline)}</p>` : ''}</div><div class="footer-links">${locations}${phone}${email}</div><div class="footer-social">${social}</div></div><div class="footer-bottom"><nav aria-label="Legal">${legal}</nav>${state.config.legal.copyright ? `<span class="footer-copyright">${esc(state.config.legal.copyright)}</span>` : ''}</div>${state.config.legal.disclaimer ? `<p class="footer-disclaimer">${esc(state.config.legal.disclaimer)}</p>` : ''}</div></footer>`;
}
function propertyCard(property) {
  const base = routeFor('properties', '/properties').replace(/\/$/, '');
  const href = `#${base}/${encodeURIComponent(property.id)}`;
  const image = safeImage(property.image) ? imageTag(property.image, property.name, 'property-image') : '<div class="property-image-placeholder" aria-hidden="true"></div>';
  return `<a class="property-card" href="${esc(href)}">${image}<div class="property-body"><h3 class="property-name">${esc(property.name)}</h3><p class="property-location">${esc([property.location, property.country].filter(Boolean).join(', '))}</p><div class="property-meta"><span>${esc(property.type)}</span><span aria-hidden="true">→</span></div></div></a>`;
}
function propertiesGrid(properties) { return `<div class="property-grid">${properties.map(propertyCard).join('')}</div>`; }
function renderHero() {
  const home = state.config.home;
  const image = safeImage(home.heroImage);
  return `<section class="hero${image ? '' : ' hero-without-image'}"><div class="container hero-inner"><div class="hero-copy"><h1>${esc(home.heroTitle || state.config.brand.name)}</h1>${home.heroText ? `<p class="hero-text">${esc(home.heroText)}</p>` : ''}</div>${image ? `<img class="hero-image" src="${esc(image)}" alt="" fetchpriority="high">` : ''}</div></section>`;
}
function renderHome() {
  const home = state.config.home;
  const intro = home.introTitle || home.introText ? `<section class="section"><div class="container intro"><h2>${esc(home.introTitle)}</h2>${home.introText ? `<p>${esc(home.introText)}</p>` : ''}</div></section>` : '';
  const stats = home.stats.length ? `<section class="section section-muted"><div class="container">${home.statsTitle ? `<h2>${esc(home.statsTitle)}</h2>` : ''}<div class="stats-grid">${home.stats.map(stat => `<article class="stat"><div class="stat-label">${esc(stat.label)}</div><div class="stat-value">${esc(stat.value)}</div>${stat.description ? `<p>${esc(stat.description)}</p>` : ''}${stat.footnote ? `<p class="stat-footnote">${esc(stat.footnote)}</p>` : ''}</article>`).join('')}</div>${home.statsNote ? `<p class="stats-note">${esc(home.statsNote)}</p>` : ''}</div></section>` : '';
  const properties = `<section class="section"><div class="container"><div class="section-heading"><h2>${esc(home.propertiesTitle || 'Properties')}</h2></div>${state.config.properties.length ? propertiesGrid(state.config.properties.slice(0, 6)) : `<p class="empty-state">${esc(home.emptyProperties)}</p>`}</div></section>`;
  return renderHero() + intro + stats + properties;
}
function innerHero(title, description) {
  return `<section class="inner-hero"><div class="container"><h1>${esc(title)}</h1>${description ? `<p>${esc(description)}</p>` : ''}</div></section>`;
}
function renderProperties() {
  const page = pageById('properties') || { label: 'Properties' };
  return innerHero(page.label, page.description || '') + `<section class="inner-content"><div class="container">${state.config.properties.length ? propertiesGrid(state.config.properties) : `<p class="empty-state">${esc(state.config.home.emptyProperties)}</p>`}</div></section>`;
}
function renderAbout() {
  const about = state.config.about;
  const content = about.paragraphs.length ? about.paragraphs.map(paragraph => `<p>${esc(paragraph)}</p>`).join('') : `<p class="empty-state">${esc(about.emptyMessage)}</p>`;
  return innerHero(about.title, about.description) + `<section class="inner-content"><div class="container prose">${content}</div></section>`;
}
function renderMap() {
  const map = state.config.map;
  if (!map.enabled) return '';
  const url = safeMap(map.embedUrl);
  return `<section class="map-section"><h2>${esc(map.title || 'Location')}</h2>${map.location ? `<p>${esc(map.location)}</p>` : ''}${url ? `<iframe class="map-frame" src="${esc(url)}" title="${esc(map.title || map.location || 'Location map')}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>` : `<p class="empty-state">${esc(map.emptyMessage)}</p>`}</section>`;
}
function renderContact() {
  const contact = state.config.contact;
  const form = contact.form;
  const locations = contact.locations.map(location => `<a href="${esc(safeExternal(location.url))}" rel="noopener noreferrer">${esc(location.label)}</a>`).join('');
  const phone = contact.phone ? `<a href="tel:${esc(contact.phone.replace(/[^+\d]/g, ''))}">${esc(contact.phone)}</a>` : '';
  const email = contact.email ? `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>` : '';
  const hasDetails = Boolean(contact.description || phone || email || locations);
  const details = hasDetails ? `<aside class="contact-details"><h2>${esc(state.config.brand.name)}</h2>${contact.description ? `<p>${esc(contact.description)}</p>` : ''}${phone}${email}${locations}</aside>` : '';
  const inquiryForm = `<form class="contact-form" id="contact-form"><div class="form-grid"><div class="form-field"><label for="contact-name">${esc(form.nameLabel)}</label><input id="contact-name" name="name" required maxlength="120" autocomplete="name"></div><div class="form-field"><label for="contact-email">${esc(form.emailLabel)}</label><input id="contact-email" name="email" type="email" required maxlength="254" autocomplete="email"></div><div class="form-field"><label for="contact-phone">${esc(form.phoneLabel)}</label><input id="contact-phone" name="phone" type="tel" maxlength="40" autocomplete="tel"></div><div class="form-field"><label for="contact-country">${esc(form.countryLabel)}</label><input id="contact-country" name="country" maxlength="120" autocomplete="country-name"></div><div class="form-field form-field-full"><label for="contact-message">${esc(form.messageLabel)}</label><textarea id="contact-message" name="message" required minlength="5" maxlength="5000"></textarea></div></div><div class="honeypot" aria-hidden="true"><label for="contact-website">Website</label><input id="contact-website" name="website" tabindex="-1" autocomplete="off"></div><input type="hidden" name="formStartedAt" value="${Date.now()}"><input type="hidden" name="idempotencyKey" value="${esc(newId())}"><button class="button" type="submit">${esc(form.submitLabel)}</button><div class="form-message" id="contact-confirmation" role="status" hidden></div><div class="form-message error" id="contact-error" role="alert" hidden></div></form>`;
  return innerHero(contact.title, '') + `<section class="inner-content"><div class="container"><div class="contact-layout${details ? '' : ' contact-layout-form-only'}">${details}${inquiryForm}</div>${renderMap()}</div></section>`;
}
function renderLegal(id) {
  const legal = state.config.legal[id];
  const page = pageById(id) || { label: legal.title };
  const content = legal.paragraphs.length ? legal.paragraphs.map(paragraph => `<p>${esc(paragraph)}</p>`).join('') : `<p class="empty-state">${esc(state.config.legal.emptyMessage)}</p>`;
  return innerHero(legal.title || page.label, '') + `<section class="inner-content"><div class="container prose">${legal.updated ? `<p class="updated">${esc(legal.updated)}</p>` : ''}${content}</div></section>`;
}
function renderPropertyDetail(route) {
  const base = routeFor('properties', '/properties').replace(/\/$/, '');
  let id = route.slice(base.length + 1);
  try { id = decodeURIComponent(id); } catch (error) {}
  const property = state.config.properties.find(item => item.id === id);
  if (!property) return renderNotFound();
  const image = safeImage(property.image) ? imageTag(property.image, property.name, 'detail-image') : '<div class="detail-image-placeholder" aria-hidden="true"></div>';
  const features = property.features.length ? `<ul class="detail-list">${property.features.map(feature => `<li>${esc(feature)}</li>`).join('')}</ul>` : '';
  const external = property.url ? `<a class="button button-secondary" href="${esc(safeExternal(property.url))}" target="_blank" rel="noopener noreferrer">${esc(property.urlLabel || 'View listing')}</a>` : '';
  return innerHero(property.name, [property.location, property.country].filter(Boolean).join(', ')) + `<section class="inner-content"><div class="container property-detail">${image}<div class="detail-copy"><h2>${esc(property.name)}</h2><p>${esc(property.description)}</p>${features}<div class="detail-actions">${external}<a class="button" href="#${esc(routeFor('contact', '/contact'))}">${esc(state.config.contact.form.submitLabel)}</a></div></div></div></section>`;
}
function renderNotFound() {
  return `<section class="not-found"><div class="container"><h1>${esc(state.config.notFound.title)}</h1>${state.config.notFound.text ? `<p>${esc(state.config.notFound.text)}</p>` : ''}<a class="button" href="#${esc(routeFor('home', '/'))}">${esc(state.config.notFound.linkLabel)}</a></div></section>`;
}
function renderPublic(route) {
  const page = state.config.pages.find(item => item.visible && item.route === route);
  const propertyBase = routeFor('properties', '/properties').replace(/\/$/, '');
  let content;
  let title;
  let description;
  if (page?.id === 'home') { content = renderHome(); title = state.config.seo.title || state.config.brand.name; description = state.config.seo.description; }
  else if (page?.id === 'properties') { content = renderProperties(); title = page.label; description = page.description || ''; }
  else if (page?.id === 'about') { content = renderAbout(); title = state.config.about.title; description = state.config.about.description; }
  else if (page?.id === 'contact') { content = renderContact(); title = state.config.contact.title; description = state.config.contact.description; }
  else if (page && ['privacy', 'terms'].includes(page.id)) { content = renderLegal(page.id); title = state.config.legal[page.id].title; description = ''; }
  else if (route.startsWith(`${propertyBase}/`)) {
    content = renderPropertyDetail(route);
    let property = null;
    try { const id = decodeURIComponent(route.slice(propertyBase.length + 1)); property = state.config.properties.find(item => item.id === id) || null; } catch (error) {}
    title = property?.name || state.config.notFound.title;
    description = property?.description || '';
  }
  else { content = renderNotFound(); title = state.config.notFound.title; description = ''; }
  document.title = page?.id === 'home' || !page && !route.startsWith(`${propertyBase}/`) ? title : `${title} | ${state.config.brand.name}`;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = description || state.config.seo.description || '';
  siteRoot.innerHTML = renderHeader() + `<main id="main">${content}</main>` + renderFooter();
}
function renderSite(route) {
  siteRoot.hidden = false;
  adminRoot.hidden = true;
  document.body.classList.remove('admin-mode');
  renderPublic(route);
  window.scrollTo(0, 0);
}

/* Administration */
function adminField(label, path, value, options = {}) {
  const type = options.type || 'text';
  const lines = Boolean(options.lines);
  const full = options.full ? ' admin-field-full' : '';
  const display = lines && Array.isArray(value) ? value.join('\n') : value ?? '';
  const attributes = `data-config-field="${esc(path)}"${lines ? ' data-config-type="lines"' : ''}${options.number ? ' data-config-type="number"' : ''}`;
  const control = type === 'textarea' || lines
    ? `<textarea ${attributes} rows="${options.rows || 4}">${esc(display)}</textarea>`
    : `<input type="${esc(type)}" ${attributes} value="${esc(display)}"${options.number ? ' step="any"' : ''}>`;
  return `<div class="admin-field${full}"><label>${esc(label)}</label>${control}${options.help ? `<small>${esc(options.help)}</small>` : ''}</div>`;
}
function adminCheckbox(label, path, checked) {
  return `<div class="admin-field"><label><input type="checkbox" data-config-field="${esc(path)}" data-config-type="checkbox" ${checked ? 'checked' : ''}> ${esc(label)}</label></div>`;
}
function adminImage(path, label) {
  const value = String(getPath(state.adminDraft, path) || '');
  const friendly = value.startsWith('data:') ? '' : value;
  const preview = safeImage(value) ? `<img src="${esc(safeImage(value))}" alt="">` : '<span>No image selected</span>';
  return `<div class="admin-field admin-field-full"><label>${esc(label)}</label><div class="admin-image-actions"><input type="text" data-image-url="${esc(path)}" value="${esc(friendly)}" placeholder="https://example.com/image.png"><input type="hidden" data-config-field="${esc(path)}" value="${esc(value)}"><input type="file" data-image-upload="${esc(path)}" accept="image/png,image/jpeg,image/webp,image/gif"></div><div class="admin-image-preview" data-image-preview="${esc(path)}">${preview}</div><small>Paste an image URL or choose a PNG, JPEG, WebP, or GIF up to 512 KB.</small></div>`;
}
function collectionControls(path, index, count) {
  return `<div class="collection-actions"><button type="button" data-action="move-collection" data-collection="${esc(path)}" data-index="${index}" data-direction="-1" ${index === 0 ? 'disabled' : ''}>Up</button><button type="button" data-action="move-collection" data-collection="${esc(path)}" data-index="${index}" data-direction="1" ${index === count - 1 ? 'disabled' : ''}>Down</button><button type="button" data-action="delete-collection" data-collection="${esc(path)}" data-index="${index}">Delete</button></div>`;
}
function adminCollection(path, title, fields, addLabel) {
  const collection = getPath(state.adminDraft, path) || [];
  const cards = collection.map((item, index) => {
    item = item && typeof item === 'object' ? item : {};
    const body = fields.map(([label, key, options = {}]) => key === 'image' || key === 'icon' ? adminImage(`${path}.${index}.${key}`, label) : adminField(label, `${path}.${index}.${key}`, item[key] ?? '', options)).join('');
    return `<div class="collection-card"><div class="collection-card-header"><h3>${esc(item.name || item.label || `${title} ${index + 1}`)}</h3>${collectionControls(path, index, collection.length)}</div><div class="admin-form-grid">${body}</div></div>`;
  }).join('');
  return `<section class="admin-panel"><div class="admin-panel-header"><div><h2>${esc(title)}</h2><p>Add or remove entries. Empty entries are not published.</p></div><button class="button button-secondary button-small" type="button" data-action="add-collection" data-collection="${esc(path)}">${esc(addLabel)}</button></div>${cards || '<p>No entries have been added.</p>'}</section>`;
}
function paragraphEditor(path, title) {
  const paragraphs = getPath(state.adminDraft, path) || [];
  return `<section class="admin-panel"><h2>${esc(title)}</h2>${paragraphs.map((paragraph, index) => adminField(`Paragraph ${index + 1}`, `${path}.${index}`, paragraph, { full: true, type: 'textarea' })).join('')}<div class="admin-actions"><button class="button button-secondary button-small" type="button" data-action="add-paragraph" data-path="${esc(path)}">Add paragraph</button><button class="button button-secondary button-small" type="button" data-action="delete-paragraph" data-path="${esc(path)}" data-index="${Math.max(0, paragraphs.length - 1)}">Remove last</button></div></section>`;
}
function renderSiteAdmin() {
  const c = state.adminDraft;
  return `<section class="admin-panel"><div class="admin-panel-header"><div><h2>Site settings</h2><p>Enter your own business details here. Blank fields stay blank on the public site.</p></div></div><div class="admin-form-grid">${adminField('Site name', 'brand.name', c.brand.name)}${adminField('Legal entity name', 'brand.legalName', c.brand.legalName)}${adminField('Tagline', 'brand.tagline', c.brand.tagline, { full: true })}${adminField('SEO title', 'seo.title', c.seo.title, { full: true })}${adminField('SEO description', 'seo.description', c.seo.description, { full: true, type: 'textarea' })}</div>${adminImage('brand.logo', 'Brand logo')}</section><section class="admin-panel"><h2>Footer and legal</h2><div class="admin-form-grid">${adminField('Copyright', 'legal.copyright', c.legal.copyright, { full: true })}${adminField('Footer disclaimer', 'legal.disclaimer', c.legal.disclaimer, { full: true, type: 'textarea' })}${adminField('Privacy title', 'legal.privacy.title', c.legal.privacy.title)}${adminField('Terms title', 'legal.terms.title', c.legal.terms.title)}</div></section>${paragraphEditor('legal.privacy.paragraphs', 'Privacy content')}${paragraphEditor('legal.terms.paragraphs', 'Terms content')}<section class="admin-panel"><h2>Colors</h2><div class="admin-form-grid">${[['accent', 'Accent'], ['accentDark', 'Dark accent'], ['ink', 'Text'], ['muted', 'Muted text'], ['paper', 'Page background'], ['mist', 'Muted background'], ['line', 'Borders']].map(([key, label]) => adminField(label, `theme.${key}`, c.theme[key], { type: 'color' })).join('')}</div></section>`;
}
function renderHomeAdmin() {
  const c = state.adminDraft;
  return `<section class="admin-panel"><h2>Home content</h2><div class="admin-form-grid">${adminField('Hero title', 'home.heroTitle', c.home.heroTitle, { full: true })}${adminField('Hero text', 'home.heroText', c.home.heroText, { full: true, type: 'textarea' })}${adminField('Introduction title', 'home.introTitle', c.home.introTitle, { full: true })}${adminField('Introduction text', 'home.introText', c.home.introText, { full: true, type: 'textarea' })}${adminField('Properties heading', 'home.propertiesTitle', c.home.propertiesTitle)}${adminField('Statistics heading', 'home.statsTitle', c.home.statsTitle)}${adminField('Statistics note', 'home.statsNote', c.home.statsNote, { full: true, type: 'textarea' })}${adminField('Empty properties message', 'home.emptyProperties', c.home.emptyProperties, { full: true })}</div>${adminImage('home.heroImage', 'Hero image')}</section>${adminCollection('home.stats', 'Statistics', [['Label', 'label'], ['Value', 'value'], ['Description', 'description', { full: true, type: 'textarea' }], ['Footnote', 'footnote', { full: true, type: 'textarea' }]], 'Add statistic')}`;
}
function renderPropertiesAdmin() {
  return adminCollection('properties', 'Properties', [['ID', 'id'], ['Name', 'name'], ['Location', 'location'], ['Country', 'country'], ['Type', 'type'], ['Description', 'description', { full: true, type: 'textarea' }], ['Features (one per line)', 'features', { full: true, lines: true }], ['Image', 'image'], ['Listing URL', 'url', { full: true }], ['Listing link label', 'urlLabel']], 'Add property');
}
function renderContactAdmin() {
  const c = state.adminDraft;
  return `<section class="admin-panel"><h2>Contact details</h2><div class="admin-form-grid">${adminField('Contact title', 'contact.title', c.contact.title)}${adminField('Contact description', 'contact.description', c.contact.description, { full: true, type: 'textarea' })}${adminField('Phone', 'contact.phone', c.contact.phone)}${adminField('Email', 'contact.email', c.contact.email)}${adminField('Name label', 'contact.form.nameLabel', c.contact.form.nameLabel)}${adminField('Email label', 'contact.form.emailLabel', c.contact.form.emailLabel)}${adminField('Phone label', 'contact.form.phoneLabel', c.contact.form.phoneLabel)}${adminField('Country label', 'contact.form.countryLabel', c.contact.form.countryLabel)}${adminField('Message label', 'contact.form.messageLabel', c.contact.form.messageLabel)}${adminField('Submit label', 'contact.form.submitLabel', c.contact.form.submitLabel)}${adminField('Confirmation', 'contact.form.confirmation', c.contact.form.confirmation, { full: true, type: 'textarea' })}</div></section>${adminCollection('contact.locations', 'Locations', [['Label', 'label'], ['URL', 'url', { full: true }]], 'Add location')}${adminCollection('contact.social', 'Footer social icons', [['Label', 'label'], ['URL', 'url', { full: true }], ['Original icon', 'icon']], 'Add social icon')}<section class="admin-panel"><h2>Google Maps</h2><p>Use the embed URL from Google Maps → Share → Embed a map. The map works with locations in any country.</p><div class="admin-form-grid">${adminCheckbox('Enable map', 'map.enabled', c.map.enabled)}${adminField('Map title', 'map.title', c.map.title)}${adminField('Location label', 'map.location', c.map.location, { full: true })}${adminField('Google Maps embed URL', 'map.embedUrl', c.map.embedUrl, { full: true })}</div></section>`;
}
function renderAboutAdmin() {
  const about = state.adminDraft.about;
  return `<section class="admin-panel"><h2>About page</h2><div class="admin-form-grid">${adminField('Title', 'about.title', about.title)}${adminField('Description', 'about.description', about.description, { full: true, type: 'textarea' })}</div></section>${paragraphEditor('about.paragraphs', 'About content')}`;
}
function renderInquiriesAdmin() {
  if (state.inquiriesError) return `<section class="admin-panel"><h2>Inquiry inbox</h2><p class="form-message error">${esc(state.inquiriesError)}</p><button class="button button-secondary button-small" type="button" data-action="retry-inquiries">Try again</button></section>`;
  if (!state.inquiriesLoaded) return '<section class="admin-panel"><p>Loading inquiries…</p></section>';
  const cards = state.inquiries.map(inquiry => `<article class="inquiry-card"><div class="admin-panel-header"><div><h3>${esc(inquiry.name)}</h3><div class="inquiry-meta"><a href="mailto:${esc(inquiry.email)}">${esc(inquiry.email)}</a>${inquiry.phone ? ` · ${esc(inquiry.phone)}` : ''}${inquiry.country ? ` · ${esc(inquiry.country)}` : ''}</div></div><span class="status-badge">${esc(inquiry.status)}</span></div><p class="inquiry-message">${esc(inquiry.message)}</p><div class="inquiry-meta">Received ${esc(inquiry.created_at)}</div><div class="inquiry-actions">${inquiry.status !== 'read' ? `<button class="button button-secondary button-small" type="button" data-action="inquiry-status" data-id="${esc(inquiry.id)}" data-status="read">Mark read</button>` : ''}${inquiry.status !== 'archived' ? `<button class="button button-secondary button-small" type="button" data-action="inquiry-status" data-id="${esc(inquiry.id)}" data-status="archived">Archive</button>` : ''}<button class="button button-danger button-small" type="button" data-action="inquiry-delete" data-id="${esc(inquiry.id)}">Delete</button></div></article>`).join('');
  return `<section class="admin-panel"><div class="admin-panel-header"><div><h2>Inquiry inbox</h2><p>Messages are stored on the server. Newest messages appear first.</p></div><button class="button button-secondary button-small" type="button" data-action="export-inquiries">Export CSV</button></div><div class="inquiry-list">${cards || '<p>No inquiries have been received.</p>'}</div></section>`;
}
function adminGate(content) {
  return `<div class="admin-topbar"><div class="admin-topbar-inner"><a class="brand" href="#/">${brandMarkup()}</a><a href="#/">Back to site</a></div></div><div class="container"><div class="admin-gate">${content}</div></div>`;
}
function renderLogin(message = '', messageType = 'error') {
  let recovery = `<div class="recovery-links"><button type="button" data-action="recovery-mode" data-mode="code">Use a recovery code</button><button type="button" data-action="recovery-mode" data-mode="email">Email a recovery link</button></div>`;
  if (state.recoveryMode === 'code') recovery = `<form id="recovery-code-form"><h2>Use a recovery code</h2><p>Enter the one-time code and choose a new password.</p><div class="form-field"><label for="recovery-code">Recovery code</label><input id="recovery-code" name="recoveryCode" required maxlength="64" autocomplete="off"></div><div class="form-field"><label for="recovery-new-password">New password</label><input id="recovery-new-password" name="newPassword" type="password" required minlength="12" maxlength="200" autocomplete="new-password"></div><button class="button" type="submit">Reset password</button><div class="form-message error" id="recovery-code-message" role="alert" hidden></div><button class="recovery-back" type="button" data-action="recovery-mode" data-mode="">Back to sign in</button></form>`;
  else if (state.recoveryMode === 'email') recovery = `<form id="recovery-email-form"><h2>Email a recovery link</h2><p>If email recovery is configured, a single-use link will be sent to the recovery contact.</p><div class="form-field"><label for="recovery-email">Recovery email</label><input id="recovery-email" name="email" type="email" required maxlength="254" autocomplete="email"></div><button class="button" type="submit">Send recovery link</button><div class="form-message" id="recovery-email-message" role="status" hidden></div><div class="form-message error" id="recovery-email-error" role="alert" hidden></div><button class="recovery-back" type="button" data-action="recovery-mode" data-mode="">Back to sign in</button></form>`;
  adminRoot.innerHTML = adminGate(`<h1>Site administration</h1><p>Enter the administrator password configured for this site.</p><form id="admin-login"><div class="form-field"><label for="admin-password">Password</label><input id="admin-password" type="password" required maxlength="200" autocomplete="current-password"></div><button class="button" type="submit">Sign in</button><div class="form-message ${messageType === 'success' ? '' : 'error'}" id="admin-login-message" role="alert" ${message ? '' : 'hidden'}>${esc(message)}</div></form>${recovery}`);
}
function renderRecoveryReset(token) {
  adminRoot.innerHTML = adminGate(`<h1>Choose a new password</h1><p>This recovery link can be used once. Choose a password with at least 12 characters.</p><form id="token-recovery-form" data-token="${esc(token)}"><div class="form-field"><label for="token-new-password">New password</label><input id="token-new-password" name="newPassword" type="password" required minlength="12" maxlength="200" autocomplete="new-password"></div><button class="button" type="submit">Reset password</button><div class="form-message error" id="token-recovery-message" role="alert" hidden></div></form>`);
}
function renderAdminShell() {
  const tabs = [{ key: 'site', label: 'Site settings' }, { key: 'home', label: 'Home' }, { key: 'properties', label: 'Properties' }, { key: 'about', label: 'About' }, { key: 'contact', label: 'Contact & map' }, { key: 'inquiries', label: 'Inquiries' }];
  let content = renderSiteAdmin();
  if (state.adminTab === 'home') content = renderHomeAdmin();
  else if (state.adminTab === 'properties') content = renderPropertiesAdmin();
  else if (state.adminTab === 'about') content = renderAboutAdmin();
  else if (state.adminTab === 'contact') content = renderContactAdmin();
  else if (state.adminTab === 'inquiries') content = renderInquiriesAdmin();
  const configTab = state.adminTab !== 'inquiries';
  adminRoot.innerHTML = `<div class="admin-topbar"><div class="admin-topbar-inner"><a class="brand" href="#/">${brandMarkup()}</a><div class="admin-topbar-actions"><a href="#/">Back to site</a><button class="admin-small-button" type="button" data-action="admin-logout">Log out</button></div></div></div><div class="container"><div class="admin-header"><div><h1>Site administration</h1><p>Changes are saved to the site database when you select Save changes.</p></div>${configTab ? '<button class="button" type="button" data-action="save-config">Save changes</button>' : ''}</div><div class="admin-layout"><nav class="admin-nav" aria-label="Administration sections">${tabs.map(tab => `<button type="button" data-action="admin-tab" data-tab="${tab.key}" class="${state.adminTab === tab.key ? 'is-active' : ''}">${esc(tab.label)}</button>`).join('')}</nav><div class="admin-content">${content}</div></div></div></div>`;
}
async function showAdmin() {
  siteRoot.hidden = true;
  adminRoot.hidden = false;
  document.body.classList.add('admin-mode');
  const recoveryToken = recoveryTokenFromRoute(currentRoute());
  if (recoveryToken) { state.recoveryMode = ''; renderRecoveryReset(recoveryToken); return; }
  if (currentRoute().startsWith('/admin/recover/')) { renderLogin(); return; }
  if (!state.adminCsrf) {
    try {
      const session = await api('/api/admin/session');
      if (session.authenticated && session.csrfToken) {
        state.adminCsrf = session.csrfToken;
        sessionStorage.setItem('site_admin_csrf', state.adminCsrf);
      } else {
        state.adminCsrf = '';
        sessionStorage.removeItem('site_admin_csrf');
      }
    } catch (error) { state.adminCsrf = ''; }
  }
  if (!isAdminRoute(currentRoute())) return;
  if (!state.adminCsrf) { renderLogin(); return; }
  if (!state.adminDraft) {
    try { state.adminDraft = normalizeConfig(await api('/api/admin/config', { headers: { 'X-CSRF-Token': state.adminCsrf } }), state.defaults); }
    catch (error) {
      if (error.status === 401) { state.adminCsrf = ''; sessionStorage.removeItem('site_admin_csrf'); renderLogin('Your session has expired. Please sign in again.'); }
      else renderLogin(error.message);
      return;
    }
  }
  if (!isAdminRoute(currentRoute())) return;
  renderAdminShell();
  if (state.adminTab === 'inquiries' && !state.inquiriesLoaded) loadInquiries();
}
async function saveAdminConfig() {
  if (!state.adminDraft) return;
  toast.hidden = true;
  try {
    const result = await adminApi('/api/admin/config', { method: 'PUT', body: JSON.stringify({ config: state.adminDraft }) });
    state.adminDraft = result.config;
    state.config = normalizeConfig(result.config, state.defaults);
    applyTheme();
    if (currentRoute() === '/admin') renderAdminShell();
    else renderSite(currentRoute());
    showToast('Changes saved.');
  } catch (error) {
    if (error.status === 401) { state.adminCsrf = ''; sessionStorage.removeItem('site_admin_csrf'); renderLogin('Your session has expired. Please sign in again.'); }
    else showToast(error.message);
  }
}
async function loadInquiries() {
  state.inquiriesError = '';
  try {
    const result = await adminApi('/api/admin/inquiries');
    state.inquiries = result.inquiries;
    state.inquiriesLoaded = true;
    if (currentRoute() === '/admin') renderAdminShell();
  } catch (error) {
    state.inquiriesError = error.message;
    state.inquiriesLoaded = true;
    if (currentRoute() === '/admin') renderAdminShell();
  }
}
function blankCollection(path) {
  if (path === 'properties') return { id: `property-${Date.now()}`, name: '', location: '', country: '', type: '', description: '', features: [], image: '', url: '', urlLabel: 'View listing' };
  if (path === 'home.stats') return { label: '', value: '', description: '', footnote: '' };
  if (path === 'contact.locations') return { label: '', url: '' };
  if (path === 'contact.social') return { label: '', url: '', icon: '' };
  return {};
}
function updateImagePreview(path) {
  const value = getPath(state.adminDraft, path) || '';
  document.querySelectorAll('[data-image-preview]').forEach(preview => {
    if (preview.dataset.imagePreview !== path) return;
    const source = safeImage(value);
    preview.innerHTML = source ? `<img src="${esc(source)}" alt="">` : '<span>No image selected</span>';
  });
}
function downloadCsv(filename, rows) {
  const cell = value => {
    let text = String(value ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const blob = new Blob([rows.map(row => row.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Events */
document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const action = trigger.dataset.action;
  if (action === 'toggle-menu') {
    const nav = document.getElementById('primary-nav');
    const open = nav?.classList.toggle('is-open');
    trigger.setAttribute('aria-expanded', String(Boolean(open)));
  } else if (action === 'recovery-mode') {
    state.recoveryMode = trigger.dataset.mode || '';
    renderLogin();
  } else if (action === 'admin-tab') {
    state.adminTab = trigger.dataset.tab;
    renderAdminShell();
    if (state.adminTab === 'inquiries' && !state.inquiriesLoaded) loadInquiries();
  } else if (action === 'save-config') saveAdminConfig();
  else if (action === 'admin-logout') {
    adminApi('/api/admin/logout', { method: 'POST' }).catch(() => {}).finally(() => {
      state.adminCsrf = ''; state.adminDraft = null; state.inquiriesLoaded = false; state.recoveryMode = '';
      sessionStorage.removeItem('site_admin_csrf'); renderLogin();
    });
  } else if (action === 'add-collection') {
    const path = trigger.dataset.collection;
    getPath(state.adminDraft, path).push(blankCollection(path));
    renderAdminShell();
  } else if (action === 'delete-collection') {
    const path = trigger.dataset.collection;
    getPath(state.adminDraft, path).splice(Number(trigger.dataset.index), 1);
    renderAdminShell();
  } else if (action === 'move-collection') {
    const path = trigger.dataset.collection; const collection = getPath(state.adminDraft, path);
    const index = Number(trigger.dataset.index); const target = index + Number(trigger.dataset.direction);
    if (target >= 0 && target < collection.length) [collection[index], collection[target]] = [collection[target], collection[index]];
    renderAdminShell();
  } else if (action === 'add-paragraph') {
    getPath(state.adminDraft, trigger.dataset.path).push(''); renderAdminShell();
  } else if (action === 'delete-paragraph') {
    const path = trigger.dataset.path; const paragraphs = getPath(state.adminDraft, path);
    if (paragraphs.length) paragraphs.splice(Number(trigger.dataset.index), 1); renderAdminShell();
  } else if (action === 'retry-inquiries') {
    state.inquiriesLoaded = false; loadInquiries();
  } else if (action === 'inquiry-status') {
    adminApi('/api/admin/inquiries', { method: 'PATCH', body: JSON.stringify({ id: trigger.dataset.id, status: trigger.dataset.status }) }).then(() => { state.inquiriesLoaded = false; return loadInquiries(); }).catch(error => showToast(error.message));
  } else if (action === 'inquiry-delete') {
    if (!window.confirm('Delete this inquiry?')) return;
    adminApi('/api/admin/inquiries', { method: 'DELETE', body: JSON.stringify({ id: trigger.dataset.id }) }).then(() => { state.inquiriesLoaded = false; return loadInquiries(); }).catch(error => showToast(error.message));
  } else if (action === 'export-inquiries') {
    downloadCsv('inquiries.csv', [['Name', 'Email', 'Phone', 'Country', 'Message', 'Status', 'Received'], ...state.inquiries.map(item => [item.name, item.email, item.phone, item.country, item.message, item.status, item.created_at])]);
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.dataset.imageUrl && state.adminDraft) {
    const path = target.dataset.imageUrl;
    setPath(state.adminDraft, path, target.value);
    const hidden = [...document.querySelectorAll('[data-config-field]')].find(input => input.dataset.configField === path);
    if (hidden) hidden.value = target.value;
    updateImagePreview(path);
    return;
  }
  const field = target.closest('[data-config-field]');
  if (!field || !state.adminDraft) return;
  let value = field.value;
  if (field.dataset.configType === 'checkbox') value = field.checked;
  else if (field.dataset.configType === 'number') value = Number(value);
  else if (field.dataset.configType === 'lines') value = value.split('\n').map(line => line.trim()).filter(Boolean);
  setPath(state.adminDraft, field.dataset.configField, value);
});

document.addEventListener('change', event => {
  const upload = event.target.closest('[data-image-upload]');
  if (!upload || !state.adminDraft) return;
  const file = upload.files?.[0];
  if (!file) return;
  const max = state.config.admin?.maxImageBytes || 524288;
  if (file.size > max || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    showToast('Choose a PNG, JPEG, WebP, or GIF up to 512 KB.'); upload.value = ''; return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const path = upload.dataset.imageUpload;
    setPath(state.adminDraft, path, reader.result);
    const hidden = [...document.querySelectorAll('[data-config-field]')].find(input => input.dataset.configField === path);
    if (hidden) hidden.value = reader.result;
    const friendly = document.querySelector(`[data-image-url="${path}"]`);
    if (friendly) friendly.value = '';
    updateImagePreview(path);
  };
  reader.readAsDataURL(file);
});

function recoveryComplete(message) {
  state.recoveryMode = '';
  state.adminCsrf = '';
  state.adminDraft = null;
  state.inquiriesLoaded = false;
  sessionStorage.removeItem('site_admin_csrf');
  if (currentRoute().startsWith('/admin/recover/')) history.replaceState(null, '', '#admin');
  renderLogin(message, 'success');
}
async function submitPasswordRecovery(form, payload, messageElement) {
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  messageElement.hidden = true;
  try {
    await api('/api/admin/recover', { method: 'POST', body: JSON.stringify(payload) });
    recoveryComplete('Password reset successfully. Sign in with your new password.');
  } catch (error) {
    messageElement.textContent = error.message;
    messageElement.hidden = false;
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}

document.addEventListener('submit', event => {
  if (event.target.id === 'recovery-code-form') {
    event.preventDefault();
    const data = new FormData(event.target);
    submitPasswordRecovery(event.target, { recoveryCode: data.get('recoveryCode'), newPassword: data.get('newPassword') }, document.getElementById('recovery-code-message'));
    return;
  }
  if (event.target.id === 'token-recovery-form') {
    event.preventDefault();
    const data = new FormData(event.target);
    submitPasswordRecovery(event.target, { token: event.target.dataset.token, newPassword: data.get('newPassword') }, document.getElementById('token-recovery-message'));
    return;
  }
  if (event.target.id === 'recovery-email-form') {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('button[type="submit"]');
    const message = document.getElementById('recovery-email-message');
    const errorMessage = document.getElementById('recovery-email-error');
    const data = new FormData(form);
    button.disabled = true; message.hidden = true; errorMessage.hidden = true;
    api('/api/admin/recover-email', { method: 'POST', body: JSON.stringify({ email: data.get('email') }) })
      .then(() => { message.textContent = 'If the address matches the recovery contact, a recovery link has been sent.'; message.hidden = false; })
      .catch(error => { errorMessage.textContent = error.message; errorMessage.hidden = false; })
      .finally(() => { button.disabled = false; });
    return;
  }
  if (event.target.id === 'admin-login') {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    const message = document.getElementById('admin-login-message');
    button.disabled = true;
    api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: document.getElementById('admin-password').value }) })
      .then(result => {
        state.recoveryMode = '';
        state.adminCsrf = result.csrfToken;
        sessionStorage.setItem('site_admin_csrf', state.adminCsrf);
        state.adminDraft = null; state.inquiriesLoaded = false;
        return showAdmin();
      })
      .catch(error => { message.textContent = error.message; message.hidden = false; })
      .finally(() => { button.disabled = false; });
    return;
  }
  if (event.target.id === 'contact-form') {
    event.preventDefault();
    const form = event.target;
    const button = form.querySelector('button[type="submit"]');
    const confirmation = document.getElementById('contact-confirmation');
    const errorMessage = document.getElementById('contact-error');
    confirmation.hidden = true; errorMessage.hidden = true;
    const data = new FormData(form);
    const key = String(data.get('idempotencyKey') || newId());
    const payload = { name: data.get('name'), email: data.get('email'), phone: data.get('phone'), country: data.get('country'), message: data.get('message'), website: data.get('website'), formStartedAt: Number(data.get('formStartedAt')) };
    button.disabled = true;
    api('/api/inquiries', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify(payload) })
      .then(result => {
        form.reset();
        form.elements.formStartedAt.value = Date.now();
        form.elements.idempotencyKey.value = newId();
        confirmation.textContent = state.config.contact.form.confirmation;
        confirmation.hidden = false;
      })
      .catch(error => {
        if (error.status === 409) form.elements.idempotencyKey.value = newId();
        errorMessage.textContent = error.message;
        errorMessage.hidden = false;
      })
      .finally(() => { button.disabled = false; });
  }
});

document.addEventListener('click', event => {
  if (event.target.closest('.primary-nav a')) {
    document.getElementById('primary-nav')?.classList.remove('is-open');
    document.querySelector('[data-action="toggle-menu"]')?.setAttribute('aria-expanded', 'false');
  }
  if (event.target.closest('.skip-link')) {
    event.preventDefault();
    const main = document.getElementById('main') || adminRoot;
    main?.setAttribute('tabindex', '-1'); main?.focus();
  }
});
window.addEventListener('hashchange', () => { if (isAdminRoute(currentRoute())) showAdmin(); else renderSite(currentRoute()); });

function renderFallbackPage() {
  state.defaults = normalizeConfig(state.defaults);
  state.config = normalizeConfig(state.config, state.defaults);
  siteRoot.hidden = false;
  adminRoot.hidden = true;
  document.body.classList.remove('admin-mode');
  try {
    renderSite(currentRoute());
  } catch (error) {
    // If saved content is unexpectedly malformed, keep a useful page visible
    // rather than leaving the browser on a blank white screen.
    console.error('Unable to render saved site content:', error);
    siteRoot.innerHTML = `<header class="site-header"><div class="header-inner"><span class="brand-name">Housing</span></div></header><main id="main"><section class="hero hero-without-image"><div class="container hero-inner"><div class="hero-copy"><h1>Property investment opportunities</h1><p class="hero-text">The site is temporarily showing basic content. Please refresh to try again.</p></div></div></section></main>`;
  }
}

async function init() {
  let defaults = clone(FALLBACK_DEFAULTS);
  try {
    const response = await fetch('/site-defaults.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Defaults request failed (${response.status}).`);
    defaults = normalizeConfig(await response.json());
  } catch (error) {
    // The complete fallback above keeps the public shell available.
  }
  state.defaults = defaults;
  let config = defaults;
  try { config = normalizeConfig(await api('/api/config'), defaults); } catch (error) {}
  state.config = config;
  applyTheme();
  if (isAdminRoute(currentRoute())) await showAdmin(); else renderSite(currentRoute());
}
init().catch(error => {
  console.error('Site initialization failed:', error);
  renderFallbackPage();
});
