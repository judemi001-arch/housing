const siteRoot = document.getElementById('site-root');
const adminRoot = document.getElementById('admin-root');
const toast = document.getElementById('toast');
const ADMIN_IMAGE_MAX_MB = 3;
const ADMIN_IMAGE_MAX_BYTES = ADMIN_IMAGE_MAX_MB * 1024 * 1024;

const state = {
  config: null,
  user: null,
  dashboard: null,
  dashboardError: '',
  authMessage: '',
  adminMessage: '',
  adminConfig: null,
  adminSection: 'brand',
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
// Keep the offline fallback useful when both configuration requests fail.
Object.assign(FALLBACK_CONFIG, {
  "about": {
    "eyebrow": "About {{brand.name}}",
    "title": "About our company.",
    "description": "Placeholder introduction to your company and investment approach. Replace this text in the admin.",
    "paragraphs": [
      "Placeholder company story. Replace this paragraph with your approved company background.",
      "Placeholder investment approach. Replace this paragraph with your approved strategy.",
      "Placeholder team and partner information. Add approved profiles in the admin."
    ],
    "storyTitle": "Our story",
    "approachTitle": "Our approach",
    "approachText": "Placeholder approach text. Replace this text with your approved investment approach.",
    "emptyMessage": "Company story paragraphs will appear here. Add them in the admin."
  },
  "contact": {
    "eyebrow": "Contact",
    "title": "Let’s talk about real estate.",
    "description": "Placeholder contact introduction. Replace this text with your approved contact details and inquiry instructions.",
    "phone": "+1 414 644 0353",
    "email": "investors@midloch.com",
    "locations": [
      {
        "label": "CHICAGO",
        "url": "https://midloch.com/contact"
      },
      {
        "label": "MILWAUKEE",
        "url": "https://midloch.com/contact"
      },
      {
        "label": "MINNEAPOLIS",
        "url": "https://midloch.com/contact"
      }
    ],
    "social": [
      {
        "label": "Youtube",
        "url": "https://www.youtube.com/channel/UCiumyglsZgw3Gb5zcW2Vggw"
      },
      {
        "label": "Linkedin",
        "url": "https://www.linkedin.com/company/midloch-investment-partners/"
      }
    ],
    "form": {
      "nameLabel": "Name",
      "emailLabel": "Email",
      "messageLabel": "How can we help?",
      "submitLabel": "Send placeholder inquiry",
      "confirmation": "Placeholder confirmation. Replace this message after reviewing the inquiry workflow.",
      "namePlaceholder": "Your name",
      "emailPlaceholder": "you@example.com",
      "messagePlaceholder": "Tell us how we can help.",
      "requiredNote": "Please complete all required fields."
    },
    "detailsTitle": "Contact details",
    "formTitle": "Send an inquiry",
    "formDescription": "Placeholder form introduction. Replace this text with your inquiry instructions.",
    "locationsTitle": "Office locations",
    "socialTitle": "Social links",
    "phoneLabel": "Phone",
    "emailLabel": "Email",
    "phoneEmpty": "Phone number placeholder — add it in the admin.",
    "emailEmpty": "Email address placeholder — add it in the admin.",
    "locationsEmpty": "Office locations will appear here. Add them in the admin.",
    "socialEmpty": "Social links will appear here. Add them in the admin."
  },
  "legal": {
    "privacy": {
      "title": "Placeholder Privacy Policy",
      "updated": "Placeholder effective date",
      "paragraphs": [
        "Placeholder privacy text. Replace this with reviewed legal language before publishing."
      ],
      "emptyMessage": "Placeholder legal content. Replace this text with reviewed legal language before publishing."
    },
    "terms": {
      "title": "Placeholder Terms of Use",
      "updated": "Placeholder revision date",
      "paragraphs": [
        "Placeholder terms text. Replace this with reviewed legal language before publishing."
      ],
      "emptyMessage": "Placeholder legal content. Replace this text with reviewed legal language before publishing."
    },
    "disclosure": {
      "title": "Placeholder Disclaimer",
      "updated": "Important placeholder information",
      "paragraphs": [
        "Placeholder disclaimer. Review legal, financial, and investment language before publishing."
      ],
      "emptyMessage": "Placeholder legal content. Replace this text with reviewed legal language before publishing."
    },
    "copyright": "© 2025 {{brand.legalName}}.",
    "disclaimer": "DISCLAIMER: This website is for informational and discussion purposes only and is not investment, legal, business, financial, tax or investment advice or an offer to sell or a solicitation of an offer to buy an interest in any opportunity. Please read the full disclaimer.",
    "poweredBy": "Powered by MadeDaily® Secure & Compliant™",
    "emptyMessage": "Placeholder legal content. Add reviewed legal text in the admin."
  },
  "pages": [
    {
      "id": "home",
      "label": "Home",
      "route": "/",
      "visible": true,
      "nav": true,
      "footer": false,
      "eyebrow": "",
      "title": "",
      "description": ""
    },
    {
      "id": "offerings",
      "label": "Offerings",
      "route": "/offerings",
      "visible": true,
      "nav": true,
      "footer": true,
      "eyebrow": "Investment offerings",
      "title": "Explore investment opportunities.",
      "description": "Placeholder introduction to your investment plans. Replace this text with approved information about your approach and opportunities."
    },
    {
      "id": "dashboard",
      "label": "Dashboard",
      "route": "/dashboard",
      "visible": true,
      "nav": true,
      "footer": true,
      "eyebrow": "Dashboard",
      "title": "Portfolio dashboard.",
      "description": "Explore portfolio statistics and illustrative planning tools."
    },
    {
      "id": "portfolio",
      "label": "Portfolio",
      "route": "/portfolio",
      "visible": true,
      "nav": true,
      "footer": true,
      "eyebrow": "Portfolio",
      "title": "Explore our investment properties.",
      "description": "Placeholder portfolio introduction. Replace this text with your approved property and investment overview."
    },
    {
      "id": "about",
      "label": "About",
      "route": "/about",
      "visible": true,
      "nav": true,
      "footer": true,
      "eyebrow": "About {{brand.name}}",
      "title": "About our company.",
      "description": "Placeholder introduction to your company and investment approach. Replace this text in the admin."
    },
    {
      "id": "contact",
      "label": "Contact",
      "route": "/contact",
      "visible": true,
      "nav": true,
      "footer": true,
      "eyebrow": "Contact",
      "title": "Let’s talk about real estate.",
      "description": "Placeholder contact introduction. Replace this text with your approved contact details and inquiry instructions."
    },
    {
      "id": "investors",
      "label": "Investors",
      "route": "/investors",
      "visible": true,
      "nav": false,
      "footer": true,
      "eyebrow": "Investors",
      "title": "Investor resources.",
      "description": "Placeholder investor resources introduction. Replace this text with approved information for your investors."
    },
    {
      "id": "faq",
      "label": "FAQ",
      "route": "/faq",
      "visible": true,
      "nav": false,
      "footer": true,
      "eyebrow": "FAQ",
      "title": "Frequently asked questions.",
      "description": "Placeholder FAQ introduction. Replace this text with your approved frequently asked questions introduction."
    },
    {
      "id": "privacy",
      "label": "Privacy Policy",
      "route": "/privacy",
      "visible": true,
      "nav": false,
      "footer": true,
      "eyebrow": "Privacy & Terms",
      "title": "Privacy Policy",
      "description": ""
    },
    {
      "id": "terms",
      "label": "Terms of Use",
      "route": "/terms",
      "visible": true,
      "nav": false,
      "footer": true,
      "eyebrow": "Privacy & Terms",
      "title": "Terms of Use",
      "description": ""
    },
    {
      "id": "disclosure",
      "label": "Disclaimer",
      "route": "/disclosure",
      "visible": true,
      "nav": false,
      "footer": true,
      "eyebrow": "Important information",
      "title": "Disclaimer",
      "description": ""
    }
  ],
  "notFound": {
    "title": "Page not found",
    "text": "The page you requested could not be found.",
    "linkLabel": "Back to home"
  },
  "offeringsIntro": {
    "eyebrow": "Investment offerings",
    "title": "Explore investment opportunities.",
    "description": "Placeholder introduction to your investment plans. Replace this text with approved information about your approach and opportunities.",
    "returnLabel": "Illustrative return",
    "holdLabel": "Target hold",
    "planWindowLabel": "Plan window",
    "startLabel": "Starts",
    "endLabel": "Ends",
    "minimumLabel": "Minimum investment",
    "learnMoreLabel": "Learn more",
    "emptyMessage": "Investment plans will appear here. Add your first plan in the admin.",
    "requestLabel": "Request this plan",
    "dashboardLabel": "View in dashboard",
    "registerLabel": "Create an account",
    "yearsSuffix": "years"
  },
  "offeringsDisclaimer": "PLACEHOLDER — hypothetical illustration only; not a forecast. Replace and review before publishing.",
  "investors": {
    "eyebrow": "Investors",
    "title": "Investor resources.",
    "description": "Placeholder investor resources introduction. Replace this text with approved information for your investors.",
    "items": [
      {
        "name": "Investor name placeholder",
        "role": "Investor profile placeholder",
        "quote": "Replace this placeholder with an approved investor comment.",
        "image": ""
      }
    ],
    "caveat": "Placeholder note: replace with your approved investor publishing policy.",
    "resourcesTitle": "Investor resources",
    "resourcesText": "Placeholder resource introduction. Replace this text with your approved investor resources and next steps.",
    "emptyMessage": "Investor comments will appear here. Add approved comments in the admin.",
    "dashboardCta": "Open my dashboard",
    "registerCta": "Create an account"
  },
  "faq": {
    "eyebrow": "FAQ",
    "title": "Frequently asked questions.",
    "description": "Placeholder FAQ introduction. Replace this text with your approved frequently asked questions introduction.",
    "items": [
      {
        "question": "What does {{brand.name}} invest in?",
        "answer": "Placeholder answer. Replace this text with your approved investment focus."
      },
      {
        "question": "Where is {{brand.name}} based?",
        "answer": "Placeholder answer. Replace this text with your office location."
      },
      {
        "question": "How can I contact {{brand.name}}?",
        "answer": "Placeholder answer. Replace this text with your approved contact details."
      },
      {
        "question": "How do I request an investment?",
        "answer": "Placeholder answer. Replace this text with your investment request instructions."
      }
    ],
    "emptyMessage": "Questions and answers will appear here. Add them in the admin.",
    "contactTitle": "Still have a question?",
    "contactText": "Placeholder contact invitation. Replace this text with your approved contact instructions.",
    "contactCta": "Contact us"
  },
  "team": {
    "eyebrow": "Team placeholder",
    "title": "Placeholder team",
    "description": "Placeholder team introduction. Add approved profiles only.",
    "items": [
      {
        "name": "Team member name placeholder",
        "role": "Role or title placeholder",
        "bio": "Replace this placeholder biography with an approved profile.",
        "image": ""
      }
    ],
    "emptyMessage": "Team profiles will appear here. Add an approved profile in the admin."
  },
  "partners": {
    "eyebrow": "Partners placeholder",
    "title": "Placeholder partners",
    "description": "Placeholder partners introduction. Add approved partners only.",
    "items": [
      {
        "name": "Partner name placeholder",
        "url": "",
        "logo": ""
      }
    ],
    "emptyMessage": "Partner profiles will appear here. Add an approved partner in the admin."
  },
  "portfolio": {
    "eyebrow": "Portfolio",
    "title": "Explore our investment properties.",
    "description": "Placeholder portfolio introduction. Replace this text with your approved property and investment overview.",
    "propertiesTitle": "Featured properties",
    "emptyMessage": "Property listings will appear here. Add your first property in the admin.",
    "detailTitle": "Property overview",
    "detailText": "Placeholder property details. Replace this text with approved property information.",
    "listingCta": "View original listing",
    "contactCta": "Ask about this property",
    "ctaTitle": "Interested in a property?",
    "ctaText": "Placeholder call to action. Replace this text with your approved invitation to contact the team.",
    "ctaLabel": "Contact us"
  }
});


function clone(value) { return JSON.parse(JSON.stringify(value)); }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character])); }
function getPath(object, path) { return path.split('.').reduce((value, key) => value == null ? undefined : value[key], object); }
function setPath(object, path, value) {
  const parts = String(path).split('.');
  let current = object;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (['__proto__', 'prototype', 'constructor'].includes(part)) return object;
    if (index === parts.length - 1) { current[part] = value; break; }
    const next = parts[index + 1];
    if (!current[part] || typeof current[part] !== 'object') current[part] = /^\d+$/.test(next) ? [] : {};
    current = current[part];
  }
  return object;
}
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
  if (input.startsWith('#/') || input.startsWith('assets/')) return input;
  if (input.startsWith('/') && !input.startsWith('//') && !input.includes('\\')) return input;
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
function portalRoute() { return routeFor('dashboard', '/dashboard'); }
function portalHash() { return `#${portalRoute()}`; }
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
  const portalHref = state.user ? portalHash() : (safeUrl(state.config.brand.clientPortalUrl) || '#/login');
  const portalLabel = state.user ? 'My dashboard' : (state.config.brand.clientPortalLabel || 'Client Portal');
  return `<header class="site-header"><div class="header-inner">
    <a class="brand" href="#${esc(homeRoute())}" aria-label="${text(state.config.brand.name)} home">${brandMarkup()}</a>
    <button class="menu-toggle" type="button" data-action="toggle-menu" aria-label="Toggle navigation" aria-expanded="false" aria-controls="primary-nav"><span></span><span></span><span></span></button>
    <nav class="primary-nav" id="primary-nav" aria-label="Primary navigation">${links}<a class="nav-client-portal" href="${esc(portalHref)}">${esc(portalLabel)}</a></nav>
    <div class="header-actions"><a class="client-portal" href="${esc(state.user ? '#/profile' : portalHref)}">${esc(state.user ? 'Profile' : portalLabel)} <span aria-hidden="true">↗</span></a></div>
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
  return `<section class="inner-hero"><div class="container">${page.eyebrow ? `<p class="eyebrow">${text(page.eyebrow)}</p>` : ''}<h1>${text(page.title || page.label || 'Placeholder page heading. Replace this text in the admin.')}</h1>${page.description ? `<p>${text(page.description)}</p>` : ''}</div></section>`;
}
function pageContent(id, data = {}) {
  const page = pageById(id) || {};
  return {
    ...page,
    ...data,
    eyebrow: data.eyebrow || page.eyebrow || '',
    title: data.title || page.title || page.label || '',
    description: data.description || page.description || ''
  };
}
function paragraphsMarkup(items, emptyMessage = '') {
  const message = emptyMessage || 'Placeholder content. Add text in the admin.';
  const values = Array.isArray(items) && items.length ? items : [message];
  return values.map(item => `<p>${text(item)}</p>`).join('');
}
function pageCta(title, body, label, route = contactRoute()) {
  if (!title && !body && !label) return '';
  return `<section class="inner-content page-cta"><div class="container page-cta-inner"><div><h2>${text(title)}</h2><p>${text(body)}</p></div>${label ? `<a class="button button-dark" href="#${esc(route)}">${text(label)} <span aria-hidden="true">→</span></a>` : ''}</div></section>`;
}
function renderPortfolio() {
  const data = state.config.portfolio || {};
  const page = pageContent('portfolio', data);
  const properties = state.config.properties || [];
  const cards = properties.length ? propertyGrid(properties) : `<p class="empty-state">${text(data.emptyMessage || state.config.home.emptyProperties)}</p>`;
  return innerHero(page) + `<section class="inner-content portfolio-page"><div class="container"><div class="page-section-heading"><h2>${text(data.propertiesTitle)}</h2></div>${cards}</div></section>` + pageCta(data.ctaTitle, data.ctaText, data.ctaLabel);
}
function renderAbout() {
  const data = state.config.about || {};
  const page = pageContent('about', data);
  return innerHero(page) + `<section class="inner-content about-story"><div class="container legal-page"><h2>${text(data.storyTitle)}</h2>${paragraphsMarkup(data.paragraphs, data.emptyMessage)}</div></section><section class="inner-content partners-section about-approach"><div class="container"><h2>${text(data.approachTitle)}</h2><p>${text(data.approachText)}</p></div></section>` + renderTeamAndPartners();
}
function renderContact() {
  const page = pageById('contact') || {};
  const contact = state.config.contact || {};
  const form = contact.form || {};
  const hero = pageContent('contact', contact);
  const phone = contact.phone ? `<a href="tel:${esc(String(contact.phone).replace(/[^+\d]/g, ''))}">${text(contact.phone)}</a>` : `<p class="contact-empty">${text(contact.phoneEmpty)}</p>`;
  const email = contact.email ? `<a href="mailto:${esc(contact.email)}">${text(contact.email)}</a>` : `<p class="contact-empty">${text(contact.emailEmpty)}</p>`;
  const locations = (contact.locations || []).map(location => {
    const url = safeUrl(location.url);
    const label = text(location.label);
    return url ? `<a href="${esc(url)}">${label}</a>` : `<span>${label}</span>`;
  }).join('') || `<p class="contact-empty">${text(contact.locationsEmpty)}</p>`;
  const social = (contact.social || []).map(link => {
    const url = safeUrl(link.url);
    const label = text(link.label);
    return url ? `<a href="${esc(url)}" rel="noopener noreferrer">${label}</a>` : `<span>${label}</span>`;
  }).join('') || `<p class="contact-empty">${text(contact.socialEmpty)}</p>`;
  return innerHero(hero) + `<section class="inner-content"><div class="container contact-layout"><div class="contact-card"><h2>${text(contact.detailsTitle)}</h2><p>${text(contact.description)}</p><div class="contact-detail"><span class="contact-label">${text(contact.phoneLabel)}</span>${phone}</div><div class="contact-detail"><span class="contact-label">${text(contact.emailLabel)}</span>${email}</div><div class="contact-links"><h3>${text(contact.locationsTitle)}</h3>${locations}</div><div class="contact-links"><h3>${text(contact.socialTitle)}</h3>${social}</div></div><form class="contact-form" id="contact-form"><h2>${text(contact.formTitle)}</h2><p>${text(contact.formDescription)}</p><div class="form-grid"><div class="form-field"><label for="contact-name">${text(form.nameLabel || 'Name')}</label><input id="contact-name" name="name" required maxlength="120" autocomplete="name" placeholder="${text(form.namePlaceholder)}"></div><div class="form-field"><label for="contact-email">${text(form.emailLabel || 'Email')}</label><input id="contact-email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="${text(form.emailPlaceholder)}"></div><div class="form-field form-field-full"><label for="contact-message">${text(form.messageLabel || 'How can we help?')}</label><textarea id="contact-message" name="message" required minlength="5" maxlength="5000" placeholder="${text(form.messagePlaceholder)}"></textarea></div></div><p class="form-note">${text(form.requiredNote)}</p><input type="hidden" name="formStartedAt" value="${Date.now()}"><input type="hidden" name="idempotencyKey" value="${Date.now()}-${Math.random().toString(36).slice(2)}"><button class="button button-dark" type="submit">${text(form.submitLabel || 'Send inquiry')}</button><div class="confirmation" id="contact-confirmation" role="status" hidden></div><div class="form-error" id="contact-error" role="alert" hidden></div></form></div></section>`;
}
function renderLegal(id) {
  const page = pageById(id) || { label: id };
  const legalRoot = state.config.legal || {};
  const legal = legalRoot[id] || {};
  const hero = pageContent(id, { ...legal, title: legal.title || page.title });
  return innerHero(hero) + `<section class="inner-content"><div class="container legal-page">${legal.updated ? `<p class="updated">${text(legal.updated)}</p>` : ''}${paragraphsMarkup(legal.paragraphs, legal.emptyMessage || legalRoot.emptyMessage)}</div></section>`;
}
function renderCustomPage(page) {
  const ctaUrl = safeUrl(page.ctaUrl);
  const cta = page.ctaLabel && ctaUrl ? `<a class="button button-dark" href="${esc(ctaUrl)}"${ctaUrl.startsWith('#') ? '' : ' rel="noopener noreferrer"'}>${text(page.ctaLabel)} <span aria-hidden="true">→</span></a>` : '';
  return innerHero(page) + `<section class="inner-content"><div class="container legal-page">${paragraphsMarkup(page.paragraphs, page.emptyMessage)}${cta}</div></section>`;
}
function renderPropertyDetail(route) {
  const base = routeFor('portfolio', '/portfolio').replace(/\/$/, '');
  let id = route.slice(base.length + 1);
  try { id = decodeURIComponent(id); } catch (error) {}
  const property = (state.config.properties || []).find(item => item.id === id);
  if (!property) return renderNotFound();
  const data = state.config.portfolio || {};
  const externalUrl = safeUrl(property.url);
  const external = externalUrl ? `<a class="button" href="${esc(externalUrl)}" rel="noopener noreferrer">${text(property.urlLabel || data.listingCta)} <span aria-hidden="true">↗</span></a>` : '';
  const details = property.details || property.features || [];
  return `<section class="inner-hero"><div class="container"><p class="eyebrow">${text(property.type)}</p><h1>${text(property.name)}</h1><p>${text(property.location)}</p></div></section><section class="inner-content"><div class="container property-detail">${imageTag(property.image, property.name, 'detail-image')}<div class="detail-copy"><div class="detail-location">${text(property.location)}</div><h2>${text(data.detailTitle)}</h2><p>${text(property.description || data.detailText)}</p>${details.length ? `<ul class="detail-list">${details.map(detail => `<li>${text(detail)}</li>`).join('')}</ul>` : ''}<div class="detail-actions">${external}<a class="button button-dark" href="#${esc(contactRoute())}">${text(data.contactCta || state.config.home.approachCta)}</a></div></div></div></section>`;
}
function renderNotFound() {
  return `<section class="not-found"><div class="container"><h1>${text(state.config.notFound.title)}</h1><p>${text(state.config.notFound.text)}</p><a class="button button-dark" href="#${esc(homeRoute())}">${text(state.config.notFound.linkLabel)}</a></div></section>`;
}
function formatCurrency(value) {
  const number = Number(value) || 0;
  return (state.config.calculator?.currency || '$') + Math.abs(number).toLocaleString('en-US', { maximumFractionDigits: 0 });
}
function offeringIrrLabel(offering) {
  const hasRange = [offering.irrLow, offering.irrHigh].every(value => value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value)));
  if (hasRange) return `${offering.irrLow}–${offering.irrHigh}%`;
  return offering.irr || '';
}
function renderOfferings() {
  const data = state.config.offeringsIntro || {};
  const page = pageContent('offerings', data);
  const cards = (state.config.offerings || []).map(offering => {
    const detailsUrl = safeUrl(offering.url);
    const href = detailsUrl || (state.user ? portalHash() : '#/register');
    const label = detailsUrl ? data.learnMoreLabel : (state.user ? data.dashboardLabel : data.registerLabel);
    const external = detailsUrl && !detailsUrl.startsWith('#') ? ' rel="noopener noreferrer"' : '';
    const planWindow = offering.startDate || offering.endDate ? `<div class="plan-window"><span>${text(data.planWindowLabel)}</span><strong>${text(data.startLabel)}: ${text(offering.startDate || '—')}<br>${text(data.endLabel)}: ${text(offering.endDate || '—')}</strong></div>` : '';
    return `<article class="plan-card"><div class="plan-card-top"><span class="property-type">${text(offering.type)}<strong>${text(offering.location)}</strong></span><span class="plan-irr">${data.returnLabel ? `<span class="plan-irr-label">${text(data.returnLabel)}</span>` : ''}<span class="plan-irr-value">${text(offeringIrrLabel(offering))}</span></span></div><h2>${text(offering.name)}</h2><p>${text(offering.description)}</p><div class="plan-meta"><span>${text(data.holdLabel)}<strong>${esc(offering.years)} ${text(data.yearsSuffix)}</strong></span><span>${text(data.minimumLabel)}<strong>${esc(formatCurrency(offering.minimum))}</strong></span></div>${planWindow}<a class="text-link" href="${esc(href)}"${external}>${text(label || data.requestLabel)} <span aria-hidden="true">→</span></a></article>`;
  }).join('');
  return innerHero(page) + `<section class="inner-content"><div class="container"><p class="investor-intro">${text(data.description)}</p><div class="plan-grid">${cards || `<p class="empty-state">${text(data.emptyMessage)}</p>`}</div><p class="grid-disclaimer">${text(state.config.offeringsDisclaimer)}</p></div></section>`;
}
function renderInvestors() {
  const data = state.config.investors || {};
  const page = pageContent('investors', data);
  const cards = (data.items || []).map(item => `<article class="testimonial-card">${item.image ? imageTag(item.image, item.name, 'investor-photo') : ''}<h3>${text(item.name)}</h3><p class="testimonial-role">${text(item.role)}</p><blockquote>${text(item.quote)}</blockquote></article>`).join('');
  const ctaLabel = state.user ? data.dashboardCta : data.registerCta;
  const cta = `<a class="button button-dark" href="${state.user ? portalHash() : '#/register'}">${text(ctaLabel)}</a>`;
  return innerHero(page) + `<section class="inner-content"><div class="container"><p class="investor-intro">${text(data.description)}</p><div class="resource-panel"><h2>${text(data.resourcesTitle)}</h2><p>${text(data.resourcesText)}</p></div>${cards ? `<div class="testimonial-grid">${cards}</div>` : `<p class="empty-state">${text(data.emptyMessage)}</p>`}<div class="dashboard-actions resource-action">${cta}</div><p class="publishing-caveat">${text(data.caveat)}</p></div></section>`;
}
function renderFaq() {
  const data = state.config.faq || {};
  const page = pageContent('faq', data);
  const items = (data.items || []).map((item, index) => `<div class="faq-item"><button class="faq-question" type="button" data-action="toggle-faq" aria-expanded="false" aria-controls="faq-answer-${index}">${text(item.question)}<span aria-hidden="true">+</span></button><div class="faq-answer" id="faq-answer-${index}" hidden><p>${text(item.answer)}</p></div></div>`).join('');
  return innerHero(page) + `<section class="inner-content"><div class="container legal-page"><p>${text(data.description)}</p>${items || `<p class="empty-state">${text(data.emptyMessage)}</p>`}<div class="faq-contact"><h2>${text(data.contactTitle)}</h2><p>${text(data.contactText)}</p><a class="button button-dark" href="#${esc(contactRoute())}">${text(data.contactCta)}</a></div></div></section>`;
}
function renderTeamAndPartners() {
  const team = state.config.team || {};
  const partners = state.config.partners || {};
  const teamCards = (team.items || []).map(item => `<article class="team-card">${item.image ? imageTag(item.image, item.name, 'team-photo') : ''}<h3>${text(item.name)}</h3><p>${text(item.role)}</p><p>${text(item.bio)}</p></article>`).join('');
  const partnerCards = (partners.items || []).map(item => {
    const url = safeUrl(item.url);
    const content = item.logo ? imageTag(item.logo, item.name, 'partner-logo') : `<strong>${text(item.name)}</strong>`;
    return url ? `<a class="partner-card" href="${esc(url)}" rel="noopener noreferrer">${content}</a>` : `<div class="partner-card">${content}</div>`;
  }).join('');
  return `<section class="inner-content partners-section"><div class="container"><p class="eyebrow">${text(team.eyebrow)}</p><h2>${text(team.title)}</h2><p>${text(team.description)}</p>${teamCards ? `<div class="team-grid">${teamCards}</div>` : `<p class="empty-state">${text(team.emptyMessage)}</p>`}</div></section><section class="inner-content"><div class="container"><p class="eyebrow">${text(partners.eyebrow)}</p><h2>${text(partners.title)}</h2><p>${text(partners.description)}</p>${partnerCards ? `<div class="partner-grid">${partnerCards}</div>` : `<p class="empty-state">${text(partners.emptyMessage)}</p>`}</div></section>`;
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
  const dashboardCopy = state.config.dashboard || {};
  return `<section class="dashboard-page"><div class="container inner-content"><div class="dashboard-header"><div><p class="eyebrow">${text(dashboardCopy.eyebrow || 'Client portal')}</p><h1>${text(dashboardCopy.title || `Good to see you, ${(user.name || 'investor').split(' ')[0]}.`)}</h1><p>${text(dashboardCopy.description || 'Your profile, investment requests, and account activity in one place.')}</p></div><div class="dashboard-actions"><a class="button button-dark" href="#/profile">Edit profile</a><button class="button" type="button" data-action="user-logout">Log out</button></div></div><h2 class="dashboard-stats-title">${text(dashboardCopy.statsTitle || 'Portfolio at a glance')}</h2><div class="dashboard-stats"><div class="dashboard-stat"><span>Investment requests</span><strong>${investments.length}</strong></div><div class="dashboard-stat"><span>Requested amount</span><strong>${esc(formatCurrency(total))}</strong></div><div class="dashboard-stat"><span>Active requests</span><strong>${active}</strong></div></div><div class="dashboard-overview"><div class="dashboard-panel"><h3>Your profile</h3><p><strong>${text(user.name)}</strong><br>${text(user.email)}${user.phone ? `<br>${text(user.phone)}` : ''}${user.country ? `<br>${text(user.country)}` : ''}</p><a class="text-link" href="#/profile">Update profile →</a></div><div class="chart-card"><h3>${text(dashboardCopy.chartTitle || 'Account activity')}</h3><p>${text(dashboardCopy.chartNote || 'Your latest investment requests appear below. Requests are reviewed by the team and are not payments.')}</p><span class="status-pill">${investments.length ? 'Up to date' : 'Ready to begin'}</span></div></div><h2>Your investments</h2>${rows ? `<div class="investment-list">${rows}</div>` : `<div class="empty-dashboard">You have not requested an investment yet. Choose an offering below to get started.</div>`}<form class="investment-form" id="investment-form"><h2>Request an investment</h2><p>Tell us which offering you are interested in. This submits a request for review, not a payment or a guaranteed investment.</p><div class="form-grid"><div class="form-field"><label for="investment-offering">Offering</label><select id="investment-offering" name="offeringId" required><option value="">Choose an offering</option>${offerings.map(offering => `<option value="${esc(offering.id || offering.name)}">${text(offering.name)}</option>`).join('')}</select></div><div class="form-field"><label for="investment-amount">Amount (USD)</label><input id="investment-amount" name="amount" type="number" min="1000" max="100000000" step="1000" required placeholder="100000"></div></div><button class="button button-dark" type="submit">Submit request</button><div class="form-error" id="investment-error" role="alert" hidden></div><div class="form-success" id="investment-success" role="status" hidden></div></form></div></section>`;
}
function renderProfile() {
  const user = state.user || {};
  return `<section class="inner-content"><div class="container"><div class="dashboard-header"><div><p class="eyebrow">Client portal</p><h1>Your profile</h1><p>Keep your contact details up to date.</p></div><a class="button button-dark" href="${portalHash()}">Back to dashboard</a></div><div class="profile-grid"><form class="profile-card" id="profile-form"><h3>Contact details</h3><div class="form-field"><label for="profile-name">Full name</label><input id="profile-name" name="name" required maxlength="120" value="${esc(user.name || '')}" autocomplete="name"></div><div class="form-field"><label for="profile-email">Email address</label><input id="profile-email" type="email" value="${esc(user.email || '')}" readonly></div><div class="form-field"><label for="profile-phone">Phone</label><input id="profile-phone" name="phone" maxlength="40" value="${esc(user.phone || '')}" autocomplete="tel"></div><div class="form-field"><label for="profile-country">Country</label><input id="profile-country" name="country" maxlength="120" value="${esc(user.country || '')}" autocomplete="country-name"></div><button class="button button-dark" type="submit">Save profile</button><div class="form-error" id="profile-error" role="alert" hidden></div><div class="form-success" id="profile-success" role="status" hidden></div></form><div class="profile-card"><h3>Account</h3><p>${text(user.email)}</p><p>Your password is stored securely as a hash. You can log out from the dashboard.</p><button class="button" type="button" data-action="user-logout">Log out</button></div></div></div></section>`;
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
  const page = pageByRoute(route);
  const isDashboard = page?.id === 'dashboard' || (!page && route === portalRoute());
  const portfolioBase = routeFor('portfolio', '/portfolio').replace(/\/$/, '');
  if (route === '/login' || route === '/register') {
    content = state.user ? `<section class="auth-shell"><div class="container"><div class="auth-card"><h1>You’re signed in</h1><p>Your client dashboard is ready.</p><a class="button button-dark" href="${portalHash()}">Open dashboard</a></div></div></section>` : renderAuth(route === '/register' ? 'register' : 'login', state.authMessage);
    state.authMessage = '';
    title = route === '/register' ? 'Create account' : 'Client login';
  } else if (route === '/profile') {
    content = state.user ? renderProfile() : renderAuth('login', 'Sign in to edit your profile.');
    title = 'Your profile';
  } else if (isDashboard) {
    if (!state.user) content = renderAuth('login', 'Sign in to open your dashboard.');
    else {
      await loadDashboard();
      if (renderId !== state.renderId) return;
      content = !state.user ? renderAuth('login', 'Your session has ended. Sign in again.')
        : state.dashboardError && !state.dashboard ? `<section class="inner-content"><div class="container"><div class="form-error">${esc(state.dashboardError)}</div></div></section>` : renderDashboard();
    }
    title = 'Your dashboard';
  } else if (!page && portfolioBase && route.startsWith(`${portfolioBase}/`)) {
    content = renderPropertyDetail(route); title = 'Property';
  } else if (!page) {
    content = renderNotFound(); title = 'Page not found';
  } else if (page.id === 'home') {
    content = renderHome(); title = '';
  } else if (page.id === 'portfolio') {
    content = renderPortfolio(); title = page.label;
  } else if (page.id === 'offerings') {
    content = renderOfferings(); title = page.label;
  } else if (page.id === 'about') {
    content = renderAbout(); title = page.label;
  } else if (page.id === 'contact') {
    content = renderContact(); title = page.label;
  } else if (page.id === 'investors') {
    content = renderInvestors(); title = page.label;
  } else if (page.id === 'faq') {
    content = renderFaq(); title = page.label;
  } else if (['privacy', 'terms', 'disclosure'].includes(page.id)) {
    content = renderLegal(page.id); title = page.label;
  } else {
    content = renderCustomPage(page); title = page.label;
  }
  if (renderId === state.renderId) renderShell(content, title);
}
function adminGate(content, extraClass = '') {
  return `<div class="admin-topbar"><div class="admin-topbar-inner"><a class="brand" href="#/">${brandMarkup()}</a><a href="#/">Back to site</a></div></div><div class="container"><div class="admin-gate ${esc(extraClass)}">${content}</div></div>`;
}
function renderAdminLogin(message = '') {
  adminRoot.innerHTML = adminGate(`<p class="eyebrow">Administration</p><h1>Admin sign in</h1><p>Enter the password you created for this site.</p><form id="admin-login-form"><div class="form-field"><label for="admin-password">Password</label><input id="admin-password" type="password" required maxlength="200" autocomplete="current-password" aria-describedby="admin-password-help"><small id="admin-password-help">The password you created for this site’s content manager.</small></div><button class="button button-dark" type="submit">Sign in</button><div class="${message ? 'form-success' : 'form-error'}" id="admin-message" role="status" ${message ? '' : 'hidden'}>${esc(message)}</div></form>`);
}
function renderAdminSetup(token = '') {
  const changing = Boolean(token);
  const heading = changing ? 'Change your admin password' : 'Create your admin password';
  const description = changing
    ? 'Use this private, one-time link to choose a new password. You do not need your old password.'
    : 'Choose a password with at least 12 characters. This setup page and its temporary link will be used only once.';
  const buttonLabel = changing ? 'Change password' : 'Create password';
  adminRoot.innerHTML = adminGate(`<p class="eyebrow">${changing ? 'Private password reset' : 'One-time setup'}</p><h1>${heading}</h1><p>${description}</p><div class="admin-setup-note">After you save, this page will close and you can sign in with your new password.</div><form id="admin-setup-form" data-token="${esc(token)}"><div class="form-field"><label for="admin-new-password">New admin password</label><input id="admin-new-password" name="password" type="password" required minlength="12" maxlength="200" autocomplete="new-password" aria-describedby="admin-new-password-help"><small id="admin-new-password-help">Choose at least 12 characters for the content manager password.</small></div><div class="form-field"><label for="admin-confirm-password">Confirm password</label><input id="admin-confirm-password" type="password" required minlength="12" maxlength="200" autocomplete="new-password" aria-describedby="admin-confirm-password-help"><small id="admin-confirm-password-help">Re-enter the new password to confirm it.</small></div><button class="button button-dark" type="submit">${buttonLabel}</button><div class="form-error" id="admin-setup-error" role="alert" hidden></div></form>`);
}
const BUILT_IN_PAGE_IDS = new Set(['home', 'offerings', 'dashboard', 'portfolio', 'about', 'contact', 'investors', 'faq', 'privacy', 'terms', 'disclosure']);
function adminSections() { return Array.isArray(window.MIDLOCH_ADMIN_SECTIONS) ? window.MIDLOCH_ADMIN_SECTIONS : []; }
function adminFieldId(path) { return `admin-field-${String(path).replace(/[^a-zA-Z0-9_-]/g, '-')}`; }
function renderAdminField(field, config, prefix = '', sectionId = '') {
  const path = prefix ? `${prefix}.${field.path}` : field.path;
  const id = adminFieldId(`${sectionId}-${path}`);
  const helpId = `${id}-help`;
  const type = field.type || 'text';
  const value = getPath(config, path);
  const valueText = field.list === 'lines' && Array.isArray(value) ? value.join('\n') : (value ?? '');
  const required = field.required ? ' data-required="true" aria-required="true"' : '';
  const common = `data-path="${esc(path)}" data-field-type="${esc(type)}"${field.list ? ' data-list="lines"' : ''} aria-describedby="${helpId}"${required}`;
  const maxLength = field.max && !['number', 'color', 'datetime-local'].includes(type) ? ` maxlength="${esc(field.max)}"` : '';
  const min = field.min !== undefined ? ` min="${esc(field.min)}"` : '';
  const max = field.max !== undefined && type === 'number' ? ` max="${esc(field.max)}"` : '';
  const step = field.step !== undefined ? ` step="${esc(field.step)}"` : '';
  let control = '';
  if (type === 'textarea') {
    control = `<textarea id="${id}" ${common}${maxLength} rows="4">${esc(valueText)}</textarea>`;
  } else if (type === 'checkbox') {
    control = `<input id="${id}" type="checkbox" ${common}${value ? ' checked' : ''}>`;
  } else if (type === 'select') {
    const options = (field.options || []).map(option => `<option value="${esc(option.value ?? option)}" ${String(value ?? '') === String(option.value ?? option) ? 'selected' : ''}>${esc(option.label ?? option)}</option>`).join('');
    control = `<select id="${id}" ${common}>${options}</select>`;
  } else if (type === 'image') {
    const previewUrl = safeUrl(value || '');
    const preview = previewUrl ? `<img src="${esc(previewUrl)}" alt="Current image preview">` : '<span>No image selected</span>';
    control = `<div class="admin-image-control"><input id="${id}" type="text" ${common}${maxLength} value="${esc(valueText)}"><div class="admin-image-actions"><label for="${id}-upload">Upload image</label><input id="${id}-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-image-upload data-upload-target="${id}" aria-describedby="${id}-upload-help"><small id="${id}-upload-help">JPEG, PNG, WebP, or GIF up to ${ADMIN_IMAGE_MAX_MB} MB. Saved in the site database; save all changes to publish it.</small><div id="${id}-upload-status" class="admin-upload-status" role="status" hidden></div></div><div id="${id}-preview" class="admin-image-preview">${preview}</div></div>`;
  } else {
    const inputType = ['number', 'color', 'datetime-local'].includes(type) ? type : 'text';
    control = `<input id="${id}" type="${inputType}" ${common}${maxLength}${min}${max}${step} value="${esc(valueText)}">`;
  }
  const full = field.full || ['textarea', 'image'].includes(type) ? ' admin-field-full' : '';
  return `<div class="admin-field${full}"><label for="${id}">${esc(field.label)}</label>${control}<small id="${helpId}" class="admin-field-help">${esc(field.help)}</small></div>`;
}
function renderAdminCollection(item, config, sectionId) {
  const values = getPath(config, item.path);
  const entries = Array.isArray(values) ? values : [];
  const cards = entries.map((entry, index) => {
    const builtInPage = item.path === 'pages' && BUILT_IN_PAGE_IDS.has(String(entry?.id));
    const fields = (item.fields || []).filter(field => !field.customOnly || !builtInPage);
    return `<div class="collection-card"><div class="collection-card-header"><h4>${esc(item.title)} ${index + 1}</h4><button type="button" class="admin-small-button" data-action="admin-remove-item" data-collection="${esc(item.path)}" data-index="${index}">Remove</button></div><div class="admin-form-grid">${fields.map(field => renderAdminField(field, config, `${item.path}.${index}`, sectionId)).join('')}</div></div>`;
  }).join('');
  return `<section class="admin-panel admin-collection"><div class="admin-panel-header"><div><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p></div><button type="button" class="admin-small-button" data-action="admin-add-item" data-collection="${esc(item.path)}">${esc(item.addLabel || 'Add item')}</button></div>${cards || '<p class="admin-help">No items yet. Use the add button to create the first one.</p>'}</section>`;
}
function renderAdminActive(message = '', isError = false) {
  const config = state.adminConfig || state.config || {};
  const sections = adminSections();
  if (!sections.length) {
    adminRoot.innerHTML = adminGate('<h1>Content manager unavailable</h1><p>The content editor could not be loaded. Reload the page and try again.</p>');
    return;
  }
  if (!sections.some(section => section.id === state.adminSection)) state.adminSection = sections[0].id;
  const nav = sections.map(section => `<button type="button" class="${section.id === state.adminSection ? 'is-active' : ''}" data-action="admin-section" data-section="${esc(section.id)}" aria-pressed="${section.id === state.adminSection}">${esc(section.title)}</button>`).join('');
  const panels = sections.map(section => {
    const fields = (section.fields || []).map(field => renderAdminField(field, config, '', section.id)).join('');
    const collections = (section.collections || []).map(item => renderAdminCollection(item, config, section.id)).join('');
    return `<section class="admin-panel admin-section-panel" data-admin-panel="${esc(section.id)}" ${section.id === state.adminSection ? '' : 'hidden'}><div class="admin-panel-header"><div><h2>${esc(section.title)}</h2><p>${esc(section.description)}</p></div></div><div class="admin-form-grid">${fields}</div>${collections}</section>`;
  }).join('');
  adminRoot.innerHTML = adminGate(`<div class="admin-header"><div><p class="eyebrow">Administration</p><h1>Content manager</h1><p>Edit every public content area in one place. Every field includes guidance; review placeholder content before publishing.</p></div><div class="admin-actions"><a class="button" href="#/">View site</a><button class="button" type="button" data-action="admin-logout">Log out</button></div></div><form id="admin-content-form" class="admin-content-form" novalidate><div class="admin-layout"><nav class="admin-nav" aria-label="Content sections">${nav}</nav><div class="admin-content">${panels}<div class="admin-actions admin-save-actions"><button class="button button-dark" type="submit">Save all changes</button><span class="admin-save-note">Saves all sections. Upload an image first if you want to use it.</span></div><div class="${message ? (isError ? 'form-error' : 'form-success') : 'form-error'}" id="admin-content-message" role="status" ${message ? '' : 'hidden'}>${esc(message)}</div></div></div></form>`, 'admin-gate-wide admin-gate-cms');
}
function showAdminFormMessage(message, isError = true) {
  const element = document.getElementById('admin-content-message');
  if (!element) return;
  element.textContent = message;
  element.className = isError ? 'form-error' : 'form-success';
  element.hidden = false;
}
function revealAdminPanel(input) {
  const panel = input.closest('[data-admin-panel]');
  if (!panel) return;
  state.adminSection = panel.dataset.adminPanel;
  document.querySelectorAll('[data-admin-panel]').forEach(item => { item.hidden = item.dataset.adminPanel !== state.adminSection; });
  document.querySelectorAll('[data-action="admin-section"]').forEach(button => {
    const active = button.dataset.section === state.adminSection;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  input.focus();
}
function validateAdminForm(form) {
  for (const input of form.querySelectorAll('[data-path]')) {
    const value = input.type === 'checkbox' ? input.checked : String(input.value || '').trim();
    const label = input.labels?.[0]?.textContent || 'this field';
    if (input.dataset.required === 'true' && !value) {
      showAdminFormMessage(`Complete the required field: ${label}.`);
      revealAdminPanel(input);
      return false;
    }
    if (input.value && !input.checkValidity()) {
      showAdminFormMessage(`Check the value for ${label}. ${input.validationMessage || ''}`);
      revealAdminPanel(input);
      return false;
    }
  }
  return true;
}
function syncAdminForm(form) {
  const config = clone(state.adminConfig || state.config || {});
  form.querySelectorAll('[data-path]').forEach(input => {
    let value = input.value;
    if (input.type === 'checkbox') value = input.checked;
    else if (input.dataset.list === 'lines') value = String(input.value || '').split('\n').map(item => item.trim()).filter(Boolean);
    else if (input.dataset.fieldType === 'number') value = input.value === '' ? '' : Number(input.value);
    setPath(config, input.dataset.path, value);
  });
  state.adminConfig = config;
  return config;
}
async function loadAdminConfig() {
  const config = await api('/api/admin/config');
  state.adminConfig = clone(config);
  state.config = clone(config);
  delete state.config.admin;
  applyTheme();
  renderAdminActive();
}
function updateAdminImagePreview(input) {
  const preview = document.getElementById(`${input.id}-preview`);
  if (!preview) return;
  const url = safeUrl(input.value || '');
  preview.innerHTML = url ? `<img src="${esc(url)}" alt="Current image preview">` : '<span>No image selected</span>';
}
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
}
async function uploadAdminImage(input) {
  const file = input.files?.[0];
  if (!file) return;
  const status = document.getElementById(`${input.id.replace('-upload', '')}-upload-status`) || input.parentElement.querySelector('.admin-upload-status');
  if (file.size > ADMIN_IMAGE_MAX_BYTES) {
    if (status) { status.textContent = `Choose an image no larger than ${ADMIN_IMAGE_MAX_MB} MB.`; status.hidden = false; }
    input.value = '';
    return;
  }
  input.disabled = true;
  if (status) { status.textContent = 'Uploading image…'; status.hidden = false; }
  try {
    const data = await readFileAsBase64(file);
    const result = await api('/api/admin/media', { method: 'POST', headers: { 'X-CSRF-Token': state.adminCsrf }, body: JSON.stringify({ filename: file.name, contentType: file.type, data }) });
    const target = document.getElementById(input.dataset.uploadTarget);
    if (target) { target.value = result.url; target.dispatchEvent(new Event('input', { bubbles: true })); }
    if (status) { status.textContent = 'Image uploaded. Save all changes to publish it.'; status.hidden = false; }
    showToast('Image uploaded. Save all changes to publish it.');
  } catch (error) {
    if (status) { status.textContent = error.message; status.hidden = false; }
    showToast(error.message);
  } finally { input.disabled = false; }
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
      try { await loadAdminConfig(); } catch (error) { renderAdminActive(error.message, true); }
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
    state.adminCsrf = result.csrfToken || sessionStorage.getItem('midloch_admin_csrf') || '';
    if (state.adminCsrf) sessionStorage.setItem('midloch_admin_csrf', state.adminCsrf);
    try { await loadAdminConfig(); } catch (error) { renderAdminActive(error.message, true); }
  } catch (error) { message.textContent = error.message; message.className = 'form-error'; message.hidden = false; }
  finally { if (button.isConnected) button.disabled = false; }
}
async function submitAdminContent(form) {
  const button = form.querySelector('button[type="submit"]');
  const message = document.getElementById('admin-content-message');
  button.disabled = true; message.hidden = true;
  try {
    if (!validateAdminForm(form)) return;
    const config = syncAdminForm(form);
    const result = await api('/api/admin/config', { method: 'PUT', headers: { 'X-CSRF-Token': state.adminCsrf }, body: JSON.stringify({ config }) });
    state.adminConfig = clone(result.config);
    state.config = clone(result.config);
    delete state.config.admin;
    applyTheme();
    renderAdminActive('All content saved. Visit the site to see your changes.', false);
    showToast('Site content saved.');
  } catch (error) { showAdminFormMessage(error.message, true); }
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
    const dashboardHash = portalHash();
    if (location.hash === dashboardHash) await renderRoute();
    else location.hash = dashboardHash;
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
    state.adminCsrf = ''; state.adminConfig = null; sessionStorage.removeItem('midloch_admin_csrf'); renderAdminLogin();
  } else if (action === 'admin-section') {
    const form = document.getElementById('admin-content-form');
    if (form) syncAdminForm(form);
    state.adminSection = trigger.dataset.section;
    renderAdminActive();
  } else if (action === 'admin-add-item' || action === 'admin-remove-item') {
    const form = document.getElementById('admin-content-form');
    if (!form) return;
    const config = syncAdminForm(form);
    const items = getPath(config, trigger.dataset.collection);
    if (!Array.isArray(items)) return;
    if (action === 'admin-add-item') {
      const definition = adminSections().flatMap(section => section.collections || []).find(item => item.path === trigger.dataset.collection);
      const entry = clone(definition?.itemDefaults || {});
      (definition?.fields || []).forEach(field => {
        if (!(field.path in entry)) setPath(entry, field.path, field.type === 'checkbox' ? false : field.default ?? (field.list === 'lines' ? [] : ''));
      });
      items.push(entry);
    } else {
      const index = Number(trigger.dataset.index);
      if (!Number.isInteger(index) || index < 0 || index >= items.length) return;
      items.splice(index, 1);
    }
    state.adminConfig = config;
    renderAdminActive();
    showAdminFormMessage('Item updated. Save all changes to publish it.', false);
  }
});
document.addEventListener('change', event => {
  if (event.target.matches('[data-image-upload]')) uploadAdminImage(event.target);
});
document.addEventListener('input', event => {
  if (event.target.matches('[data-field-type="image"]')) updateAdminImagePreview(event.target);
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
    const response = await fetch('/api/config', { cache: 'no-cache' });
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
