const siteRoot = document.getElementById('site-root');
const adminRoot = document.getElementById('admin-root');
const toast = document.getElementById('toast');

const state = {
  config: null,
  user: null,
  dashboard: null,
  dashboardError: '',
  authMessage: '',
  adminMessage: '',
  adminSetupRequired: false,
  adminCsrf: sessionStorage.getItem('midloch_admin_csrf') || '',
  renderId: 0,
  toastTimer: null
};

const FALLBACK_CONFIG = {
  brand: { name: 'Midloch', tagline: 'Find New Value in Real Estate', legalName: 'Midloch, LLC', mark: 'assets/griffin.png', clientPortalLabel: 'Client Portal' },
  seo: { title: 'Midloch | Chicago Real Estate Investments', description: 'Value-driven real estate investments in Chicago and beyond.' },
  theme: { navy: '#081c33', navyDeep: '#05131f', gold: '#c58a2c', goldLight: '#e2b765', paper: '#ffffff', mist: '#f3f6f9', mistDeep: '#e9eff4', ink: '#102a43', muted: '#5c6b7a', line: '#dce4eb', white: '#ffffff' },
  images: { hero: 'assets/hero.jpg', building: 'assets/building.png', portfolio: 'assets/portfolio.svg', money: 'assets/money.svg' },
  home: { heroTitle: 'Looking for Chicago Investment Real Estate?', heroNote: 'Midloch Investment Partners', introTitle: 'Value-driven real estate investing.', introParagraphs: ['Midloch makes and manages real estate investments in Chicago, the Midwest, and across the United States.'], stats: [], values: [], propertiesTitle: 'Selected Investment Properties', propertyTypeLabel: 'Property Type', emptyProperties: 'No properties have been published yet.', approachTitle: 'Let’s talk about real estate.', approachText: 'Contact us to learn more about our approach.', approachCta: 'Contact us' },
  pages: [
    { id: 'home', label: 'Home', route: '/', visible: true, nav: true, footer: false },
    { id: 'offerings', label: 'Offerings', route: '/offerings', visible: true, nav: true, footer: true },
    { id: 'portfolio', label: 'Portfolio', route: '/portfolio', visible: true, nav: true, footer: true },
    { id: 'about', label: 'About', route: '/about', visible: true, nav: true, footer: true },
    { id: 'contact', label: 'Contact', route: '/contact', visible: true, nav: true, footer: true }
  ],
  properties: [], offerings: [], about: { paragraphs: [] }, contact: { locations: [], social: [], form: { nameLabel: 'Name', emailLabel: 'Email', messageLabel: 'How can we help?', submitLabel: 'Send inquiry' } },
  legal: { privacy: { paragraphs: [] }, terms: { paragraphs: [] }, disclosure: { paragraphs: [] }, copyright: '', disclaimer: '' },
  notFound: { title: 'Page not found', text: '', linkLabel: 'Back to home' }, investors: { items: [] }, faq: { items: [] }, team: { items: [] }, partners: { items: [] }
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character])); }
function getPath(object, path) { return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object); }
function resolveTokens(value) {
  let text = String(value ?? '');
  for (let pass = 0; pass < 5; pass += 1) {
    const next = text.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (match, path) => {
      const resolved = getPath(state.config, path);
      return resolved == null || typeof resolved === 'object' ? '' : String(resolved);
    });
    if (next === text) break;
    text = next;
  }
  return text;
}
function text(value) { return esc(resolveTokens(value)); }
function safeUrl(value) {
  const input = String(value || '').trim();
  if (!input) return '';
  if (input.startsWith('#/') || input.startsWith('assets/') || input.startsWith('/')) return input;
  try {
    const url = new URL(input, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.toString() : '';
  } catch (error) { return ''; }
}
function imageTag(source, alt, className = '', eager = false) {
  const url = safeUrl(source);
  if (!url) return `<span class="image-placeholder ${esc(className)}" role="img" aria-label="${esc(alt)}">${esc((state.config.brand.name || 'M').charAt(0))}</span>`;
  return `<img class="${esc(className)}" src="${esc(url)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}
function currentRoute() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  if (raw === 'admin' || raw === '/admin') return '/admin';
  return raw.startsWith('/') ? raw : `/${raw}`;
}
function privateSetupToken() {
  try { return new URLSearchParams(window.location.search).get('admin-setup') || ''; } catch (error) { return ''; }
}
function pageById(id) { return (state.config.pages || []).find(page => page.id === id); }
function pageByRoute(route) { return (state.config.pages || []).find(page => page.visible && page.route === route); }
function routeFor(id, fallback) { const page = pageById(id); return page && page.visible ? page.route : fallback; }
function homeRoute() { return routeFor('home', '/'); }
function contactRoute() { return routeFor('contact', '/contact'); }
function applyTheme() {
  const map = { navy: '--navy', navyDeep: '--navy-deep', gold: '--gold', goldLight: '--gold-light', blue: '--blue', paper: '--paper', mist: '--mist', mistDeep: '--mist-deep', ink: '--ink', muted: '--muted', line: '--line', white: '--white' };
  Object.entries(map).forEach(([key, variable]) => { if (state.config.theme?.[key]) document.documentElement.style.setProperty(variable, state.config.theme[key]); });
  document.title = resolveTokens(state.config.seo?.title || state.config.brand.name);
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = resolveTokens(state.config.seo?.description || '');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = state.config.theme?.navy || '#081c33';
}
async function api(path, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { ...options, headers });
  let data = {};
  try { data = await response.json(); } catch (error) {}
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}
function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
}
function brandMarkup() {
  const markUrl = safeUrl(state.config.brand.mark || state.config.brand.logo);
  const mark = markUrl ? `<img class="brand-mark" src="${esc(markUrl)}" alt="">` : '';
  return `${mark}<span class="brand-text">${text(state.config.brand.name)}</span>`;
}
function renderHeader() {
  const route = currentRoute();
  const links = (state.config.pages || []).filter(page => page.visible && page.nav && page.id !== 'dashboard').map(page => `<a href="#${esc(page.route)}" class="${route === page.route ? 'is-active' : ''}">${text(page.label)}</a>`).join('');
  const portalHref = state.user ? '#/dashboard' : '#/login';
  const portalLabel = state.user ? 'My dashboard' : 'Client Portal';
  return `<header class="site-header"><div class="header-inner">
    <a class="brand" href="#${esc(homeRoute())}" aria-label="${text(state.config.brand.name)} home">${brandMarkup()}</a>
    <button class="menu-toggle" type="button" data-action="toggle-menu" aria-label="Toggle navigation" aria-expanded="false" aria-controls="primary-nav"><span></span><span></span><span></span></button>
    <nav class="primary-nav" id="primary-nav" aria-label="Primary navigation">${links}<a class="nav-client-portal" href="${esc(portalHref)}">${esc(portalLabel)}</a></nav>
    <div class="header-actions"><a class="client-portal" href="${esc(state.user ? '#/profile' : portalHref)}">${esc(state.user ? 'Profile' : 'Client Portal')} <span aria-hidden="true">↗</span></a></div>
  </div></header>`;
}
function renderFooter() {
  const config = state.config;
  const footerPages = (config.pages || []).filter(page => page.visible && page.footer);
  const legalLinks = footerPages.map(page => `<a href="#${esc(page.route)}">${text(page.label)}</a>`).join('<span aria-hidden="true">|</span>');
  const locations = (config.contact.locations || []).map(location => `<a href="${esc(safeUrl(location.url))}">${text(location.label)}</a>`).join('');
  const social = (config.contact.social || []).map(link => `<a href="${esc(safeUrl(link.url))}" rel="noopener noreferrer">${text(link.label)}</a>`).join('');
  const phone = String(config.contact.phone || '');
  return `<footer class="site-footer"><div class="container">
    <div class="footer-top"><div class="footer-brand">${imageTag(config.brand.mark || config.brand.logo, '', 'footer-mark')}<p>${text(config.brand.tagline)}</p></div><nav class="footer-locations" aria-label="Office locations">${locations}${phone ? `<a href="tel:${esc(phone.replace(/[^+\d]/g, ''))}">${esc(phone)}</a>` : ''}</nav><div class="footer-social">${social}</div></div>
    <div class="legal">${legalLinks}<span class="copyright">${text(config.legal.copyright)}</span><a class="footer-admin" href="#admin">Admin</a></div>
    <p class="disclaimer">${text(config.legal.disclaimer)}</p><p class="powered">${text(config.legal.poweredBy)}</p>
  </div></footer>`;
}
function renderHero() {
  const heroImage = state.config.home.heroImage || state.config.images.hero;
  const heroNote = state.config.home.heroNote || state.config.home.heroText || state.config.brand.tagline;
  return `<section class="hero" aria-labelledby="hero-title">${imageTag(heroImage, '', 'hero-bg', true)}<div class="hero-shade"></div><div class="container hero-inner"><h1 id="hero-title">${text(state.config.home.heroTitle)}</h1><div class="hero-note">${text(heroNote)}</div></div></section>`;
}
function renderIntro() {
  const source = state.config.home.introText ? String(state.config.home.introText).split(/\n+/).filter(Boolean) : (state.config.home.introParagraphs || []);
  const paragraphs = source.map((paragraph, index) => index === 2 ? `<p><strong>${text(paragraph)}</strong></p>` : `<p>${text(paragraph)}</p>`).join('');
  return `<section class="intro" aria-labelledby="intro-title"><div class="container intro-inner"><h2 id="intro-title">${text(state.config.home.introTitle)}</h2>${paragraphs}</div></section>`;
}
function renderStats() {
  const cards = (state.config.home.stats || []).map(stat => {
    const icon = stat.icon && state.config.images[stat.icon] ? imageTag(state.config.images[stat.icon], '', 'stat-icon') : '';
    return `<article class="stat ${stat.icon === 'building' ? 'stat-volume' : ''}">${icon}<h3>${text(stat.label)}</h3><div class="stat-value">${text(stat.value)}</div><p>${text(stat.description)}</p>${stat.footnote ? `<p class="footnote">${text(stat.footnote)}</p>` : ''}</article>`;
  }).join('');
  return `<section class="track-record" id="track-record" aria-labelledby="track-title"><div class="container"><div class="section-heading"><h2 id="track-title">${text(state.config.home.trackTitle)}</h2><span class="as-of">${text(state.config.home.asOf)}</span></div><div class="stats-grid">${cards}</div><p class="stats-note">${text(state.config.home.statsNote)}</p></div></section>`;
}
function renderValues() {
  const cards = (state.config.home.values || []).map(value => `<article class="value-card">${imageTag(state.config.images[value.icon] || '', '', 'value-icon')}<h3>${text(value.title)}</h3><ul>${(value.bullets || []).map(bullet => `<li>${text(bullet)}</li>`).join('')}</ul></article>`).join('');
  return `<section class="values" aria-label="Investment advantages"><div class="container"><h2 class="sr-only">Investment advantages</h2><div class="value-grid">${cards}</div></div></section>`;
}
function propertyCard(property) {
  const base = routeFor('portfolio', '/portfolio').replace(/\/$/, '');
  return `<a class="property-card" href="#${esc(base)}/${encodeURIComponent(property.id)}">${imageTag(property.image, property.name, 'property-image', true)}<div class="property-body"><div class="property-location">${text(property.name)}</div><div class="property-city">${text(property.location)}</div><div class="property-meta"><span class="property-type">${text(state.config.home.propertyTypeLabel)}<strong>${text(property.type)}</strong></span><span class="property-arrow" aria-hidden="true">↗</span></div></div></a>`;
}
function propertyGrid(properties) { return `<div class="property-grid">${properties.map(propertyCard).join('')}</div>`; }
function renderProperties() {
  const properties = state.config.properties || [];
  return `<section class="properties" id="properties" aria-labelledby="properties-title"><div class="container"><h2 id="properties-title">${text(state.config.home.propertiesTitle)}</h2>${properties.length ? propertyGrid(properties.slice(0, 3)) : `<p>${text(state.config.home.emptyProperties)}</p>`}</div></section>`;
}
function renderApproach() {
  return `<section class="approach" id="approach" aria-labelledby="approach-title"><div class="container approach-grid"><div class="approach-visual">${imageTag(state.config.brand.mark || state.config.brand.logo, '', 'approach-mark')}<h3>${text(state.config.brand.tagline)}</h3></div><div class="approach-copy"><h2 id="approach-title">${text(state.config.home.approachTitle)}</h2><p>${text(state.config.home.approachText)}</p><a class="text-link" href="#${esc(contactRoute())}">${text(state.config.home.approachCta)} <span aria-hidden="true">→</span></a></div></div></section>`;
}
function renderHome() { return renderHero() + renderIntro() + renderStats() + renderValues() + renderProperties() + renderApproach(); }
function innerHero(page = {}) {
  return `<section class="inner-hero"><div class="container">${page.eyebrow ? `<p class="eyebrow">${text(page.eyebrow)}</p>` : ''}<h1>${text(page.title || page.label)}</h1>${page.description ? `<p>${text(page.description)}</p>` : ''}</div></section>`;
}
function renderPortfolio() {
  const page = pageById('portfolio') || { label: 'Portfolio', title: 'Our portfolio' };
  const properties = state.config.properties || [];
  return innerHero(page) + `<section class="inner-content portfolio-page"><div class="container">${properties.length ? propertyGrid(properties) : `<p>${text(state.config.home.emptyProperties)}</p>`}</div></section>`;
}
function renderAbout() {
  const page = pageById('about') || { label: 'About' };
  const about = state.config.about || {};
  return innerHero({ ...page, eyebrow: about.eyebrow || page.eyebrow, title: about.title || page.title, description: about.description || page.description }) + `<section class="inner-content"><div class="container legal-page">${(about.paragraphs || []).map(paragraph => `<p>${text(paragraph)}</p>`).join('')}</div></section>` + renderTeamAndPartners();
}
function renderContact() {
  const page = pageById('contact') || { label: 'Contact' };
  const contact = state.config.contact;
  const form = contact.form || {};
  const locations = (contact.locations || []).map(location => `<a href="${esc(safeUrl(location.url))}">${text(location.label)}</a>`).join('');
  const social = (contact.social || []).map(link => `<a href="${esc(safeUrl(link.url))}" rel="noopener noreferrer">${text(link.label)}</a>`).join('');
  return innerHero({ ...page, eyebrow: contact.eyebrow || page.eyebrow, title: contact.title || page.title, description: contact.description || page.description }) + `<section class="inner-content"><div class="container contact-layout"><div class="contact-card"><h2>${text(state.config.brand.tagline)}</h2><p>${text(contact.description)}</p>${contact.phone ? `<a href="tel:${esc(String(contact.phone).replace(/[^+\d]/g, ''))}">${esc(contact.phone)}</a>` : ''}${contact.email ? `<a href="mailto:${esc(contact.email)}">${esc(contact.email)}</a>` : ''}${locations}${social}</div><form class="contact-form" id="contact-form"><div class="form-grid"><div class="form-field"><label for="contact-name">${text(form.nameLabel || 'Name')}</label><input id="contact-name" name="name" required maxlength="120" autocomplete="name"></div><div class="form-field"><label for="contact-email">${text(form.emailLabel || 'Email')}</label><input id="contact-email" name="email" type="email" required maxlength="254" autocomplete="email"></div><div class="form-field form-field-full"><label for="contact-message">${text(form.messageLabel || 'How can we help?')}</label><textarea id="contact-message" name="message" required minlength="5" maxlength="5000"></textarea></div></div><input type="hidden" name="formStartedAt" value="${Date.now()}"><input type="hidden" name="idempotencyKey" value="${Date.now()}-${Math.random().toString(36).slice(2)}"><button class="button button-dark" type="submit">${text(form.submitLabel || 'Send inquiry')}</button><div class="confirmation" id="contact-confirmation" role="status" hidden></div><div class="form-error" id="contact-error" role="alert" hidden></div></form></div></section>`;
}
function renderLegal(id) {
  const page = pageById(id) || { label: id };
  const legal = state.config.legal[id] || { paragraphs: [] };
  return innerHero({ ...page, title: legal.title || page.title }) + `<section class="inner-content"><div class="container legal-page">${legal.updated ? `<p class="updated">${text(legal.updated)}</p>` : ''}${(legal.paragraphs || []).map(paragraph => `<p>${text(paragraph)}</p>`).join('')}</div></section>`;
}
function renderPropertyDetail(route) {
  const base = routeFor('portfolio', '/portfolio').replace(/\/$/, '');
  let id = route.slice(base.length + 1);
  try { id = decodeURIComponent(id); } catch (error) {}
  const property = (state.config.properties || []).find(item => item.id === id);
  if (!property) return renderNotFound();
  const external = property.url ? `<a class="button" href="${esc(safeUrl(property.url))}" rel="noopener noreferrer">${text(property.urlLabel || 'View original listing')} <span aria-hidden="true">↗</span></a>` : '';
  return `<section class="inner-hero"><div class="container"><p class="eyebrow">${text(property.type)}</p><h1>${text(property.name)}</h1><p>${text(property.location)}</p></div></section><section class="inner-content"><div class="container property-detail">${imageTag(property.image, property.name, 'detail-image')}<div class="detail-copy"><div class="detail-location">${text(property.location)}</div><h2>${text(property.name)}</h2><p>${text(property.description)}</p><ul class="detail-list">${(property.details || property.features || []).map(detail => `<li>${text(detail)}</li>`).join('')}</ul><div class="detail-actions">${external}<a class="button button-dark" href="#${esc(contactRoute())}">${text(state.config.home.approachCta)}</a></div></div></div></section>`;
}
function renderNotFound() {
  return `<section class="not-found"><div class="container"><h1>${text(state.config.notFound.title)}</h1><p>${text(state.config.notFound.text)}</p><a class="button button-dark" href="#${esc(homeRoute())}">${text(state.config.notFound.linkLabel)}</a></div></section>`;
}
function formatCurrency(value) {
  const number = Number(value) || 0;
  return (state.config.calculator?.currency || '$') + Math.abs(number).toLocaleString('en-US', { maximumFractionDigits: 0 });
}
function offeringIrrLabel(offering) {
  if (Number.isFinite(Number(offering.irrLow)) && Number.isFinite(Number(offering.irrHigh))) return `${offering.irrLow}–${offering.irrHigh}%`;
  return offering.irr || '';
}
function renderOfferings() {
  const page = pageById('offerings') || { label: 'Offerings', title: 'Investment offerings' };
  const intro = state.config.offeringsIntro || {};
  const cards = (state.config.offerings || []).map(offering => `<article class="plan-card"><div class="plan-card-top"><span class="property-type">${text(offering.type)}<strong>${text(offering.location)}</strong></span><span class="plan-irr">${text(offeringIrrLabel(offering))}</span></div><h2>${text(offering.name)}</h2><p>${text(offering.description)}</p><div class="plan-meta"><span>${text(intro.holdLabel || 'Target hold')}<strong>${esc(offering.years)} years</strong></span><span>${text(intro.minimumLabel || 'Minimum')}<strong>${esc(formatCurrency(offering.minimum))}</strong></span></div><a class="text-link" href="${state.user ? '#/dashboard' : '#/register'}">${state.user ? 'View in dashboard' : 'Create an account'} <span aria-hidden="true">→</span></a></article>`).join('');
  return innerHero(page) + `<section class="inner-content"><div class="container"><p class="investor-intro">${text(intro.description)}</p><div class="plan-grid">${cards || '<p>No offerings have been published yet.</p>'}</div><p class="grid-disclaimer">${text(state.config.offeringsDisclaimer)}</p></div></section>`;
}
function renderInvestors() {
  const page = pageById('investors') || { label: 'Investors' };
  const data = state.config.investors || {};
  const cards = (data.items || []).map(item => `<article class="testimonial-card">${item.image ? imageTag(item.image, item.name, 'investor-photo') : ''}<h3>${text(item.name)}</h3><p class="testimonial-role">${text(item.role)}</p><blockquote>${text(item.quote)}</blockquote></article>`).join('');
  return innerHero(page) + `<section class="inner-content"><div class="container"><p class="investor-intro">${text(data.description)}</p>${cards ? `<div class="testimonial-grid">${cards}</div>` : `<a class="button button-dark" href="${state.user ? '#/dashboard' : '#/register'}">${state.user ? 'Open my dashboard' : 'Create an account'}</a>`}<p class="publishing-caveat">${text(data.caveat)}</p></div></section>`;
}
function renderFaq() {
  const page = pageById('faq') || { label: 'FAQ' };
  const data = state.config.faq || {};
  const items = (data.items || []).map((item, index) => `<div class="faq-item"><button class="faq-question" type="button" data-action="toggle-faq" aria-expanded="false" aria-controls="faq-answer-${index}">${text(item.question)}<span aria-hidden="true">+</span></button><div class="faq-answer" id="faq-answer-${index}" hidden><p>${text(item.answer)}</p></div></div>`).join('');
  return innerHero(page) + `<section class="inner-content"><div class="container legal-page"><p>${text(data.description)}</p>${items}</div></section>`;
}
function renderTeamAndPartners() {
  const team = state.config.team || {}; const partners = state.config.partners || {};
  const teamCards = (team.items || []).map(item => `<article class="team-card">${item.image ? imageTag(item.image, item.name, 'team-photo') : ''}<h3>${text(item.name)}</h3><p>${text(item.role)}</p><p>${text(item.bio)}</p></article>`).join('');
  const partnerCards = (partners.items || []).map(item => `<a class="partner-card" href="${esc(safeUrl(item.url))}" rel="noopener noreferrer">${item.logo ? imageTag(item.logo, item.name, 'partner-logo') : `<strong>${text(item.name)}</strong>`}</a>`).join('');
  return `${teamCards ? `<section class="inner-content partners-section"><div class="container"><p class="eyebrow">${text(team.eyebrow)}</p><h2>${text(team.title)}</h2><p>${text(team.description)}</p><div class="team-grid">${teamCards}</div></div></section>` : ''}${partnerCards ? `<section class="inner-content"><div class="container"><p class="eyebrow">${text(partners.eyebrow)}</p><h2>${text(partners.title)}</h2><div class="partner-grid">${partnerCards}</div></div></section>` : ''}`;
}
function renderAuth(mode = 'login', message = '') {
  const register = mode === 'register';
  return `<section class="auth-shell"><div class="container"><div class="auth-card"><p class="eyebrow">Client portal</p><h1>${register ? 'Create your account' : 'Welcome back'}</h1><p>${register ? 'Create an account to view your profile and investment dashboard.' : 'Sign in to view your profile and investment dashboard.'}</p><form id="${register ? 'register-form' : 'login-form'}">${register ? `<div class="form-field"><label for="auth-name">Full name</label><input id="auth-name" name="name" required maxlength="120" autocomplete="name"></div>` : ''}<div class="form-field"><label for="auth-email">Email address</label><input id="auth-email" name="email" type="email" required maxlength="254" autocomplete="email"></div><div class="form-field"><label for="auth-password">Password</label><input id="auth-password" name="password" type="password" required minlength="12" maxlength="200" autocomplete="${register ? 'new-password' : 'current-password'}"></div><button class="button button-dark" type="submit">${register ? 'Create account' : 'Sign in'}</button><div class="${message ? 'form-success' : 'form-error'}" id="auth-message" role="status" ${message ? '' : 'hidden'}>${esc(message)}</div></form><p class="auth-switch">${register ? 'Already have an account?' : 'New to Midloch?'} <a href="#${register ? '#/login' : '#/register'}">${register ? 'Sign in' : 'Create an account'}</a></p></div></div></section>`;
}
function renderDashboard() {
  const data = state.dashboard || { user: state.user, investments: [] };
  const user = data.user || state.user || {};
  const investments = data.investments || [];
  const total = investments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const active = investments.filter(item => item.status !== 'rejected').length;
  const rows = investments.map(item => `<div class="investment-row"><div><strong>${text(item.offering_name)}</strong><span>${esc(item.created_at || '')}</span></div><span>${esc(formatCurrency(item.amount))}</span><span class="status-pill">${text(item.status)}</span></div>`).join('');
  const offerings = state.config.offerings || [];
  return `<section class="dashboard-page"><div class="container inner-content"><div class="dashboard-header"><div><p class="eyebrow">Client portal</p><h1>Good to see you, ${text((user.name || 'investor').split(' ')[0])}.</h1><p>Your profile, investment requests, and account activity in one place.</p></div><div class="dashboard-actions"><a class="button button-dark" href="#/profile">Edit profile</a><button class="button" type="button" data-action="user-logout">Log out</button></div></div><div class="dashboard-stats"><div class="dashboard-stat"><span>Investment requests</span><strong>${investments.length}</strong></div><div class="dashboard-stat"><span>Requested amount</span><strong>${esc(formatCurrency(total))}</strong></div><div class="dashboard-stat"><span>Active requests</span><strong>${active}</strong></div></div><div class="dashboard-overview"><div class="dashboard-panel"><h3>Your profile</h3><p><strong>${text(user.name)}</strong><br>${text(user.email)}${user.phone ? `<br>${text(user.phone)}` : ''}${user.country ? `<br>${text(user.country)}` : ''}</p><a class="text-link" href="#/profile">Update profile →</a></div><div class="chart-card"><h3>Account activity</h3><p>Your latest investment requests appear below. Requests are reviewed by the team and are not payments.</p><span class="status-pill">${investments.length ? 'Up to date' : 'Ready to begin'}</span></div></div><h2>Your investments</h2>${rows ? `<div class="investment-list">${rows}</div>` : `<div class="empty-dashboard">You have not requested an investment yet. Choose an offering below to get started.</div>`}<form class="investment-form" id="investment-form"><h2>Request an investment</h2><p>Tell us which offering you are interested in. This submits a request for review, not a payment or a guaranteed investment.</p><div class="form-grid"><div class="form-field"><label for="investment-offering">Offering</label><select id="investment-offering" name="offeringId" required><option value="">Choose an offering</option>${offerings.map(offering => `<option value="${esc(offering.id || offering.name)}">${text(offering.name)}</option>`).join('')}</select></div><div class="form-field"><label for="investment-amount">Amount (USD)</label><input id="investment-amount" name="amount" type="number" min="1000" max="100000000" step="1000" required placeholder="100000"></div></div><button class="button button-dark" type="submit">Submit request</button><div class="form-error" id="investment-error" role="alert" hidden></div><div class="form-success" id="investment-success" role="status" hidden></div></form></div></section>`;
}
function renderProfile() {
  const user = state.user || {};
  return `<section class="inner-content"><div class="container"><div class="dashboard-header"><div><p class="eyebrow">Client portal</p><h1>Your profile</h1><p>Keep your contact details up to date.</p></div><a class="button button-dark" href="#/dashboard">Back to dashboard</a></div><div class="profile-grid"><form class="profile-card" id="profile-form"><h3>Contact details</h3><div class="form-field"><label for="profile-name">Full name</label><input id="profile-name" name="name" required maxlength="120" value="${esc(user.name || '')}" autocomplete="name"></div><div class="form-field"><label for="profile-email">Email address</label><input id="profile-email" type="email" value="${esc(user.email || '')}" readonly></div><div class="form-field"><label for="profile-phone">Phone</label><input id="profile-phone" name="phone" maxlength="40" value="${esc(user.phone || '')}" autocomplete="tel"></div><div class="form-field"><label for="profile-country">Country</label><input id="profile-country" name="country" maxlength="120" value="${esc(user.country || '')}" autocomplete="country-name"></div><button class="button button-dark" type="submit">Save profile</button><div class="form-error" id="profile-error" role="alert" hidden></div><div class="form-success" id="profile-success" role="status" hidden></div></form><div class="profile-card"><h3>Account</h3><p>${text(user.email)}</p><p>Your password is stored securely as a hash. You can log out from the dashboard.</p><button class="button" type="button" data-action="user-logout">Log out</button></div></div></div></section>`;
}
function renderShell(content, title) {
  siteRoot.hidden = false;
  adminRoot.hidden = true;
  document.body.classList.remove('admin-mode');
  document.title = title ? `${title} | ${resolveTokens(state.config.brand.name)}` : resolveTokens(state.config.seo?.title || state.config.brand.name);
  siteRoot.innerHTML = renderHeader() + `<main id="main">${content}</main>` + renderFooter();
}
async function loadDashboard() {
  state.dashboardError = '';
  try {
    const data = await api('/api/dashboard');
    state.dashboard = data;
    state.user = data.user || state.user;
  } catch (error) {
    state.dashboardError = error.message;
    if (error.status === 401) { state.user = null; state.dashboard = null; }
  }
}
async function renderRoute() {
  const route = currentRoute();
  const renderId = ++state.renderId;
  if (privateSetupToken() || route === '/admin' || route.startsWith('/admin/')) { await showAdmin(); return; }
  let content;
  let title = '';
  if (route === '/login' || route === '/register') {
    content = state.user ? `<section class="auth-shell"><div class="container"><div class="auth-card"><h1>You’re signed in</h1><p>Your client dashboard is ready.</p><a class="button button-dark" href="#/dashboard">Open dashboard</a></div></div></section>` : renderAuth(route === '/register' ? 'register' : 'login', state.authMessage);
    state.authMessage = '';
    title = route === '/register' ? 'Create account' : 'Client login';
  } else if (route === '/dashboard') {
    if (!state.user) content = renderAuth('login', 'Sign in to open your dashboard.');
    else {
      await loadDashboard();
      if (renderId !== state.renderId) return;
      content = !state.user ? renderAuth('login', 'Your session has ended. Sign in again.')
        : state.dashboardError && !state.dashboard ? `<section class="inner-content"><div class="container"><div class="form-error">${esc(state.dashboardError)}</div></div></section>` : renderDashboard();
    }
    title = 'Your dashboard';
  } else if (route === '/profile') {
    content = state.user ? renderProfile() : renderAuth('login', 'Sign in to edit your profile.');
    title = 'Your profile';
  } else if (route === '/') { content = renderHome(); title = ''; }
  else if (route === '/portfolio') { content = renderPortfolio(); title = 'Portfolio'; }
  else if (route.startsWith(`${routeFor('portfolio', '/portfolio').replace(/\/$/, '')}/`)) { content = renderPropertyDetail(route); title = 'Property'; }
  else if (route === '/offerings') { content = renderOfferings(); title = 'Offerings'; }
  else if (route === '/about') { content = renderAbout(); title = 'About'; }
  else if (route === '/contact') { content = renderContact(); title = 'Contact'; }
  else if (route === '/investors') { content = renderInvestors(); title = 'Investors'; }
  else if (route === '/faq') { content = renderFaq(); title = 'FAQ'; }
  else if (['/privacy', '/terms', '/disclosure'].includes(route)) { content = renderLegal(route.slice(1)); title = route.slice(1); }
  else { content = renderNotFound(); title = 'Page not found'; }
  if (renderId === state.renderId) renderShell(content, title);
}
function adminGate(content, extraClass = '') {
  return `<div class="admin-topbar"><div class="admin-topbar-inner"><a class="brand" href="#/">${brandMarkup()}</a><a href="#/">Back to site</a></div></div><div class="container"><div class="admin-gate ${esc(extraClass)}">${content}</div></div>`;
}
function renderAdminLogin(message = '') {
  adminRoot.innerHTML = adminGate(`<p class="eyebrow">Administration</p><h1>Admin sign in</h1><p>Enter the password you created for this site.</p><form id="admin-login-form"><div class="form-field"><label for="admin-password">Password</label><input id="admin-password" type="password" required maxlength="200" autocomplete="current-password"></div><button class="button button-dark" type="submit">Sign in</button><div class="${message ? 'form-success' : 'form-error'}" id="admin-message" role="status" ${message ? '' : 'hidden'}>${esc(message)}</div></form>`);
}
function renderAdminSetup(token = '') {
  const changing = Boolean(token);
  const heading = changing ? 'Change your admin password' : 'Create your admin password';
  const description = changing
    ? 'Use this private, one-time link to choose a new password. You do not need your old password.'
    : 'Choose a password with at least 12 characters. This setup page and its temporary link will be used only once.';
  const buttonLabel = changing ? 'Change password' : 'Create password';
  adminRoot.innerHTML = adminGate(`<p class="eyebrow">${changing ? 'Private password reset' : 'One-time setup'}</p><h1>${heading}</h1><p>${description}</p><div class="admin-setup-note">After you save, this page will close and you can sign in with your new password.</div><form id="admin-setup-form" data-token="${esc(token)}"><div class="form-field"><label for="admin-new-password">New admin password</label><input id="admin-new-password" name="password" type="password" required minlength="12" maxlength="200" autocomplete="new-password"></div><div class="form-field"><label for="admin-confirm-password">Confirm password</label><input id="admin-confirm-password" type="password" required minlength="12" maxlength="200" autocomplete="new-password"></div><button class="button button-dark" type="submit">${buttonLabel}</button><div class="form-error" id="admin-setup-error" role="alert" hidden></div></form>`);
}
function renderAdminActive(message = '') {
  const brand = state.config.brand || {};
  const home = state.config.home || {};
  const heroText = home.heroText || home.heroNote || '';
  const heroImage = home.heroImage || state.config.images?.hero || '';
  adminRoot.innerHTML = adminGate(`<div class="admin-header"><div><p class="eyebrow">Administration</p><h1>Site content</h1><p>Update the home hero and brand details. Changes are saved securely and appear when you visit the site.</p></div><div class="admin-actions"><a class="button" href="#/">View site</a><button class="button" type="button" data-action="admin-logout">Log out</button></div></div><form id="admin-content-form" class="admin-panel"><div class="admin-form-grid"><div class="admin-field admin-field-full"><label for="admin-brand-name">Brand name</label><input id="admin-brand-name" name="brandName" required maxlength="120" value="${esc(brand.name || '')}"></div><div class="admin-field admin-field-full"><label for="admin-hero-title">Hero title</label><input id="admin-hero-title" name="heroTitle" required maxlength="240" value="${esc(home.heroTitle || '')}"></div><div class="admin-field admin-field-full"><label for="admin-hero-text">Hero text</label><textarea id="admin-hero-text" name="heroText" maxlength="2000">${esc(heroText)}</textarea></div><div class="admin-field admin-field-full"><label for="admin-hero-image">Hero image</label><input id="admin-hero-image" name="heroImage" maxlength="1000" value="${esc(heroImage)}"><small>Use a local assets/ path or a secure https:// image URL.</small></div></div><div class="admin-actions"><button class="button button-dark" type="submit">Save content</button></div><div class="${message ? 'form-success' : 'form-error'}" id="admin-content-message" role="status" ${message ? '' : 'hidden'}>${esc(message)}</div></form>`, 'admin-gate-wide');
}
async function showAdmin() {
  siteRoot.hidden = true;
  adminRoot.hidden = false;
  document.body.classList.add('admin-mode');
  const route = currentRoute();
  const match = route.match(/^\/admin\/setup(?:\/([^/]+))?$/);
  const queryToken = privateSetupToken();
  if (queryToken || match) {
    let token = queryToken;
    if (!token && match?.[1]) {
      try { token = decodeURIComponent(match[1]); } catch (error) {}
    }
    // Keep the one-time token out of the address bar after it has been read.
    if (window.location.search) history.replaceState(null, '', `${window.location.pathname}#/admin/setup`);
    renderAdminSetup(token);
    return;
  }
  if (route !== '/admin') { renderAdminLogin(); return; }
  try {
    const session = await api('/api/admin/session');
    if (session.authenticated) {
      state.adminCsrf = session.csrfToken || '';
      if (state.adminCsrf) sessionStorage.setItem('midloch_admin_csrf', state.adminCsrf);
      renderAdminActive();
      return;
    }
  } catch (error) {}
  try {
    const status = await api('/api/admin/setup-status');
    state.adminSetupRequired = Boolean(status.setupRequired);
  } catch (error) { state.adminSetupRequired = false; }
  if (state.adminSetupRequired) renderAdminSetup('');
  else renderAdminLogin(state.adminMessage);
  state.adminMessage = '';
}
async function submitAdminSetup(form) {
  const password = new FormData(form).get('password');
  const confirm = document.getElementById('admin-confirm-password').value;
  const error = document.getElementById('admin-setup-error');
  if (password !== confirm) { error.textContent = 'The passwords do not match.'; error.hidden = false; return; }
  const button = form.querySelector('button[type="submit"]'); button.disabled = true; error.hidden = true;
  try {
    await api('/api/admin/setup', { method: 'POST', body: JSON.stringify({ token: form.dataset.token || '', password }) });
    state.adminSetupRequired = false;
    state.adminMessage = form.dataset.token ? 'Password changed. Sign in with your new password.' : 'Password created. Sign in with your new password.';
    history.replaceState(null, '', `${window.location.pathname}#/admin`);
    renderAdminLogin(state.adminMessage);
  } catch (err) { error.textContent = err.message; error.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitAdminLogin(form) {
  const button = form.querySelector('button[type="submit"]'); const message = document.getElementById('admin-message');
  button.disabled = true; message.hidden = true;
  try {
    const result = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: document.getElementById('admin-password').value }) });
    state.adminCsrf = result.csrfToken;
    sessionStorage.setItem('midloch_admin_csrf', state.adminCsrf);
    renderAdminActive();
  } catch (error) { message.textContent = error.message; message.className = 'form-error'; message.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitAdminContent(form) {
  const data = new FormData(form);
  const button = form.querySelector('button[type="submit"]');
  const message = document.getElementById('admin-content-message');
  button.disabled = true; message.hidden = true;
  try {
    const config = clone(state.config);
    config.brand = { ...(config.brand || {}), name: String(data.get('brandName') || '').trim() };
    config.home = { ...(config.home || {}), heroTitle: String(data.get('heroTitle') || '').trim(), heroText: String(data.get('heroText') || '').trim(), heroNote: String(data.get('heroText') || '').trim(), heroImage: String(data.get('heroImage') || '').trim() };
    config.images = { ...(config.images || {}), hero: config.home.heroImage };
    const result = await api('/api/admin/config', { method: 'PUT', headers: { 'X-CSRF-Token': state.adminCsrf }, body: JSON.stringify({ config }) });
    state.config = result.config;
    applyTheme();
    renderAdminActive('Content saved. Visit the site to see your changes.');
    showToast('Site content saved.');
  } catch (error) { message.textContent = error.message; message.className = 'form-error'; message.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitAuth(form, mode) {
  const data = new FormData(form); const button = form.querySelector('button[type="submit"]'); const message = document.getElementById('auth-message');
  button.disabled = true; message.hidden = true;
  const payload = mode === 'register' ? { name: data.get('name'), email: data.get('email'), password: data.get('password') } : { email: data.get('email'), password: data.get('password') };
  try {
    const result = await api(mode === 'register' ? '/api/auth/register' : '/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
    state.user = result.user;
    state.dashboard = null;
    state.authMessage = '';
    if (location.hash === '#/dashboard') await renderRoute();
    else location.hash = '#/dashboard';
  } catch (error) { message.textContent = error.message; message.className = 'form-error'; message.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitContact(form) {
  const data = new FormData(form); const button = form.querySelector('button[type="submit"]');
  const confirmation = document.getElementById('contact-confirmation'); const errorMessage = document.getElementById('contact-error');
  confirmation.hidden = true; errorMessage.hidden = true; button.disabled = true;
  const key = String(data.get('idempotencyKey') || `${Date.now()}-${Math.random()}`);
  try {
    await api('/api/inquiries', { method: 'POST', headers: { 'Idempotency-Key': key }, body: JSON.stringify({ name: data.get('name'), email: data.get('email'), phone: '', country: '', message: data.get('message'), website: '', formStartedAt: Number(data.get('formStartedAt')) }) });
    form.reset(); confirmation.textContent = state.config.contact.form.confirmation || 'Thank you. Your inquiry has been received.'; confirmation.hidden = false;
  } catch (error) { errorMessage.textContent = error.message; errorMessage.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitInvestment(form) {
  const data = new FormData(form); const button = form.querySelector('button[type="submit"]');
  const error = document.getElementById('investment-error'); const success = document.getElementById('investment-success');
  error.hidden = true; success.hidden = true; button.disabled = true;
  try {
    await api('/api/investments', { method: 'POST', body: JSON.stringify({ offeringId: data.get('offeringId'), amount: Number(data.get('amount')) }) });
    await loadDashboard(); renderShell(renderDashboard(), 'Your dashboard'); showToast('Investment request submitted.');
  } catch (err) { error.textContent = err.message; error.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitProfile(form) {
  const data = new FormData(form); const button = form.querySelector('button[type="submit"]');
  const error = document.getElementById('profile-error'); const success = document.getElementById('profile-success');
  error.hidden = true; success.hidden = true; button.disabled = true;
  try {
    const result = await api('/api/profile', { method: 'PATCH', body: JSON.stringify({ name: data.get('name'), phone: data.get('phone'), country: data.get('country') }) });
    state.user = result.user; success.textContent = 'Profile saved.'; success.hidden = false;
  } catch (err) { error.textContent = err.message; error.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}

document.addEventListener('click', async event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const action = trigger.dataset.action;
  if (action === 'toggle-menu') {
    const nav = document.getElementById('primary-nav'); const open = nav?.classList.toggle('is-open');
    trigger.setAttribute('aria-expanded', String(Boolean(open)));
  } else if (action === 'toggle-faq') {
    const answer = document.getElementById(trigger.getAttribute('aria-controls'));
    const open = trigger.getAttribute('aria-expanded') === 'true';
    trigger.setAttribute('aria-expanded', String(!open)); if (answer) answer.hidden = open;
  } else if (action === 'user-logout') {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (error) {}
    state.user = null; state.dashboard = null; location.hash = '#/login';
  } else if (action === 'admin-logout') {
    try { await api('/api/admin/logout', { method: 'POST', headers: { 'X-CSRF-Token': state.adminCsrf } }); } catch (error) {}
    state.adminCsrf = ''; sessionStorage.removeItem('midloch_admin_csrf'); renderAdminLogin();
  }
});
document.addEventListener('submit', event => {
  const form = event.target;
  if (!['login-form', 'register-form', 'contact-form', 'investment-form', 'profile-form', 'admin-login-form', 'admin-setup-form', 'admin-content-form'].includes(form.id)) return;
  event.preventDefault();
  if (form.id === 'login-form') submitAuth(form, 'login');
  else if (form.id === 'register-form') submitAuth(form, 'register');
  else if (form.id === 'contact-form') submitContact(form);
  else if (form.id === 'investment-form') submitInvestment(form);
  else if (form.id === 'profile-form') submitProfile(form);
  else if (form.id === 'admin-login-form') submitAdminLogin(form);
  else if (form.id === 'admin-setup-form') submitAdminSetup(form);
  else if (form.id === 'admin-content-form') submitAdminContent(form);
});
window.addEventListener('hashchange', renderRoute);

async function init() {
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (!response.ok) throw new Error('Configuration unavailable');
    state.config = await response.json();
  } catch (error) {
    try {
      const response = await fetch('/site-defaults.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Configuration unavailable');
      state.config = await response.json();
    } catch (fallbackError) { state.config = clone(FALLBACK_CONFIG); }
  }
  try { const session = await api('/api/auth/session'); state.user = session.user || null; } catch (error) { state.user = null; }
  applyTheme();
  await renderRoute();
}
init().catch(error => {
  console.error('Site initialization failed:', error);
  state.config = clone(FALLBACK_CONFIG); applyTheme();
  siteRoot.hidden = false; adminRoot.hidden = true;
  siteRoot.innerHTML = renderHeader() + `<main id="main">${renderHero()}</main>` + renderFooter();
});
