const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { SqliteDatabase, getDatabase } = require('../api/_lib/database');
const { defaults, sanitizeConfig } = require('../api/_lib/config');
const { hashPassword, verifyPassword, safeMapUrl, safeExternalUrl, safeImageUrl } = require('../api/_lib/security');

const validInquiry = () => ({ name: 'Test Person', email: 'person@example.com', phone: '', country: 'Nigeria', message: 'I would like to arrange a viewing.' });
const highLimits = () => [
  { scope: 'test-ip', subject: 'one', limit: 20, windowMs: 3600000 },
  { scope: 'test-email', subject: 'two', limit: 20, windowMs: 3600000 }
];

test('Midloch defaults contain the rebuilt content and local assets', () => {
  assert.equal(defaults.brand.name, 'Midloch');
  assert.equal(defaults.properties.length, 3);
  assert.equal(defaults.home.stats.length, 3);
  assert.match(defaults.home.heroTitle, /Chicago/);
  assert.ok(defaults.offerings.length >= 3);
  for (const file of ['assets/hero.jpg', 'assets/griffin.png', 'assets/hub13.jpg', 'assets/sheridan.jpg', 'assets/jackson.jpg']) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', file)), file);
  }
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').toLowerCase();
  assert.ok(!html.includes('preloader'));
});

test('Vercel dispatcher preserves every nested API route with one function', () => {
  const { requestPath } = require('../api/index');
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  assert.equal(requestPath({ url: '/api/admin/login' }), '/api/admin/login');
  assert.equal(requestPath({ url: '/api/index?path=admin/login' }), '/api/admin/login');
  assert.equal(requestPath({ url: '/api/index', query: { path: ['auth', 'login'] } }), '/api/auth/login');
  assert.ok(vercel.rewrites.some(rule => rule.source === '/api/(.*)' && rule.destination === '/api/index?path=$1'));
});

test('Vercel cache rules protect private APIs without disabling public media caching', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const rules = vercel.headers;
  const publicRule = rules.find(rule => rule.source === '/api/(.*)');
  assert.ok(publicRule);
  assert.ok(!publicRule.headers.some(header => header.key.toLowerCase() === 'cache-control'));
  for (const source of ['/api/admin/(.*)', '/api/auth/(.*)', '/api/profile', '/api/dashboard', '/api/investments', '/api/inquiries']) {
    const rule = rules.find(candidate => candidate.source === source);
    assert.ok(rule, `missing private cache rule for ${source}`);
    assert.ok(rule.headers.some(header => header.key.toLowerCase() === 'cache-control' && header.value === 'no-store'), source);
  }
  for (const source of ['/api/config', '/api/media', '/api/legacy-image']) {
    assert.ok(!rules.some(rule => rule.source === source), `public route must not have a broad no-store rule: ${source}`);
  }
});

test('configuration preserves nested content and rejects unsafe values', () => {
  const config = sanitizeConfig({
    brand: { name: 'Example', logo: 'javascript:alert(1)' },
    theme: { accent: 'red; color: red', gold: '#123456' },
    map: { enabled: true, embedUrl: 'https://example.com/not-a-map' },
    contact: { social: [{ label: 'Social', url: 'javascript:alert(1)', icon: 'data:image/svg+xml;base64,AA==' }] },
    home: { heroTitle: 'A new hero', heroImage: 'assets/hub13.jpg' },
    properties: [{ id: 'one', name: 'Property', image: 'assets/hero.jpg', url: 'https://example.com/listing', details: ['One detail'] }]
  });
  assert.equal(config.brand.logo, '');
  assert.equal(config.theme.accent, undefined);
  assert.equal(config.theme.gold, '#123456');
  assert.equal(config.map.embedUrl, '');
  assert.equal(config.contact.social.length, 0);
  assert.equal(config.home.heroImage, 'assets/hub13.jpg');
  assert.equal(config.properties[0].url, 'https://example.com/listing');
  assert.deepEqual(config.properties[0].details, ['One detail']);
  assert.equal(safeMapUrl('https://maps.google.com/maps?q=Lagos&output=embed'), 'https://maps.google.com/maps?q=Lagos&output=embed');
  assert.equal(safeExternalUrl('javascript:alert(1)'), '');
  assert.equal(safeImageUrl('data:image/svg+xml;base64,AA=='), '');
});

test('password hashes verify without storing plaintext', async () => {
  const hash = await hashPassword('a strong test password');
  assert.ok(!hash.includes('a strong test password'));
  assert.equal(await verifyPassword('a strong test password', hash), true);
  assert.equal(await verifyPassword('wrong password', hash), false);
});

test('database idempotency prevents duplicate inquiries', async () => {
  const database = new SqliteDatabase(':memory:');
  try {
    await database.init();
    const key = '11111111-1111-4111-8111-111111111111';
    const first = await database.submitInquiry({ key, requestHash: 'same', inquiry: validInquiry(), limits: highLimits() });
    const replay = await database.submitInquiry({ key, requestHash: 'same', inquiry: validInquiry(), limits: highLimits() });
    const conflict = await database.submitInquiry({ key, requestHash: 'different', inquiry: validInquiry(), limits: highLimits() });
    assert.equal(first.status, 201);
    assert.equal(replay.replayed, true);
    assert.equal(replay.body.id, first.body.id);
    assert.equal(conflict.conflict, true);
    assert.equal((await database.listInquiries()).length, 1);
  } finally { await database.close(); }
});

test('database rate limits reject excess valid submissions', async () => {
  const database = new SqliteDatabase(':memory:');
  try {
    await database.init();
    const limits = [{ scope: 'limited', subject: 'same', limit: 1, windowMs: 3600000 }];
    const first = await database.submitInquiry({ key: '11111111-1111-4111-8111-111111111111', requestHash: 'one', inquiry: validInquiry(), limits });
    const second = await database.submitInquiry({ key: '22222222-2222-4222-8222-222222222222', requestHash: 'two', inquiry: validInquiry(), limits });
    assert.equal(first.status, 201);
    assert.equal(second.rateLimited, true);
    assert.ok(second.retryAfter > 0);
    assert.equal((await database.listInquiries()).length, 1);
  } finally { await database.close(); }
});

test('admin setup is single-use and deletes its setup token', async () => {
  const previous = process.env.ADMIN_PASSWORD_HASH;
  delete process.env.ADMIN_PASSWORD_HASH;
  const database = new SqliteDatabase(':memory:');
  try {
    await database.init();
    assert.equal((await database.getSetupStatus()).setupRequired, true);
    const initial = await database.setupAdminPassword({ newPasswordHash: 'first-hash' });
    assert.equal(initial.ok, true);
    assert.equal((await database.getSetupStatus()).setupRequired, false);
    assert.equal((await database.setupAdminPassword({ newPasswordHash: 'replay-hash' })).error, 'invalid');
    await database.createSetupToken({ tokenHash: 'hashed-setup-token', expiresAt: new Date(Date.now() + 60000).toISOString() });
    const rotated = await database.setupAdminPassword({ tokenHash: 'hashed-setup-token', newPasswordHash: 'second-hash' });
    assert.equal(rotated.ok, true);
    const tokens = await database.query('SELECT token_hash FROM admin_setup_tokens');
    assert.equal(tokens.rows.length, 0);
    assert.equal((await database.setupAdminPassword({ tokenHash: 'hashed-setup-token', newPasswordHash: 'replay-hash' })).error, 'invalid');
  } finally {
    await database.close();
    if (previous === undefined) delete process.env.ADMIN_PASSWORD_HASH;
    else process.env.ADMIN_PASSWORD_HASH = previous;
  }
});

test('environment setup links stay single-use after a restart', async () => {
  const database = new SqliteDatabase(':memory:');
  try {
    await database.init();
    const tokenHash = 'environment-setup-token-hash';
    await database.ensureSetupToken(tokenHash);
    const initial = await database.setupAdminPassword({ newPasswordHash: 'old-password-hash', expectedEnvTokenHash: tokenHash });
    assert.equal(initial.ok, true);
    const active = await database.query('SELECT used_at FROM admin_setup_tokens WHERE token_hash = $1', [tokenHash]);
    assert.equal(active.rows[0]?.used_at, null);
    const changed = await database.setupAdminPassword({ tokenHash, newPasswordHash: 'new-password-hash', expectedEnvTokenHash: tokenHash });
    assert.equal(changed.ok, true);
    await database.ensureSetupToken(tokenHash);
    const replay = await database.setupAdminPassword({ tokenHash, newPasswordHash: 'replay-hash', expectedEnvTokenHash: tokenHash });
    assert.equal(replay.error, 'invalid');
    const marker = await database.query('SELECT used_at FROM admin_setup_tokens WHERE token_hash = $1', [tokenHash]);
    assert.ok(marker.rows[0]?.used_at);
  } finally { await database.close(); }
});

test('HTTP APIs cover setup, content editing, inquiries, and the client portal', async t => {
  const names = ['NODE_ENV', 'SQLITE_PATH', 'POSTGRES_URL', 'DATABASE_URL', 'ADMIN_PASSWORD_HASH', 'ADMIN_SETUP_TOKEN', 'ADMIN_SETUP_TOKEN_HASH', 'ADMIN_RECOVERY_CODE_HASH', 'RATE_LIMIT_SECRET'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  process.env.NODE_ENV = 'test';
  process.env.SQLITE_PATH = ':memory:';
  process.env.RATE_LIMIT_SECRET = 'midloch-test-rate-secret';
  for (const name of ['POSTGRES_URL', 'DATABASE_URL', 'ADMIN_PASSWORD_HASH', 'ADMIN_SETUP_TOKEN', 'ADMIN_SETUP_TOKEN_HASH', 'ADMIN_RECOVERY_CODE_HASH']) delete process.env[name];
  const { createServer } = require('../server');
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, options = {}) => {
    const response = await fetch(base + route, options);
    let data = {};
    try { data = await response.json(); } catch (error) {}
    return { response, data };
  };
  const post = (body, cookie, extra = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...extra }, body: JSON.stringify(body) });
  let adminCookie = '';
  let csrf = '';
  let userCookie = '';
  const password = 'test-user-password-123';
  const adminPassword = 'test-admin-password-123';
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    const database = await getDatabase();
    if (database) await database.close();
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });

  await t.test('public content, health, and static Midloch assets are available', async () => {
    const health = await request('/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.data.database, 'sqlite');
    const config = await request('/api/config');
    assert.equal(config.response.status, 200);
    assert.equal(config.data.brand.name, 'Midloch');
    for (const route of ['/', '/app.js', '/styles.css', '/site-defaults.json', '/robots.txt', '/assets/hero.jpg', '/assets/griffin.png']) {
      assert.equal((await request(route)).response.status, 200, route);
    }
    assert.equal((await request('/api/admin/recover', post({}))).response.status, 404);
  });

  await t.test('admin password setup is one-time and admin login works', async () => {
    const status = await request('/api/admin/setup-status');
    assert.equal(status.data.setupRequired, true);
    const setup = await request('/api/admin/setup', post({ password: adminPassword }));
    assert.equal(setup.response.status, 200);
    assert.equal((await request('/api/admin/setup', post({ password: adminPassword }))).response.status, 400);
    assert.equal((await request('/api/admin/setup-status')).data.setupRequired, false);
    const login = await request('/api/admin/login', post({ password: adminPassword }));
    assert.equal(login.response.status, 200);
    adminCookie = login.response.headers.get('set-cookie').split(';')[0];
    csrf = login.data.csrfToken;
    assert.ok(adminCookie && csrf);
    const session = await request('/api/admin/session', { headers: { Cookie: adminCookie } });
    assert.equal(session.data.authenticated, true);
  });

  await t.test('admin content edits are returned by the public configuration', async () => {
    const saved = await request('/api/admin/config', { method: 'PUT', headers: { Cookie: adminCookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ config: {
      brand: { name: 'Midloch Test' },
      home: { heroTitle: 'Edited Chicago hero', heroImage: 'assets/hub13.jpg' },
      portfolio: { emptyMessage: 'Saved portfolio empty state' },
      legal: { privacy: { emptyMessage: 'Saved privacy empty state' } },
      partners: { items: [{ name: 'Partner without a link', url: '' }] }
    } }) });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.data.config.home.heroTitle, 'Edited Chicago hero');
    assert.equal(saved.data.config.home.heroImage, 'assets/hub13.jpg');
    assert.equal(saved.data.config.portfolio.emptyMessage, 'Saved portfolio empty state');
    assert.equal(saved.data.config.legal.privacy.emptyMessage, 'Saved privacy empty state');
    assert.equal(saved.data.config.partners.items[0].name, 'Partner without a link');
    const publicConfig = await request('/api/config');
    assert.equal(publicConfig.data.brand.name, 'Midloch Test');
    assert.equal(publicConfig.data.home.heroTitle, 'Edited Chicago hero');
    assert.equal(publicConfig.data.portfolio.emptyMessage, 'Saved portfolio empty state');
    assert.equal(publicConfig.data.legal.privacy.emptyMessage, 'Saved privacy empty state');
  });

  await t.test('inquiries remain idempotent and private', async () => {
    const key = '33333333-3333-4333-8333-333333333333';
    const options = post({ ...validInquiry(), formStartedAt: Date.now() - 5000 }, '', { 'Idempotency-Key': key });
    const first = await request('/api/inquiries', options);
    const replay = await request('/api/inquiries', options);
    assert.equal(first.response.status, 201);
    assert.equal(replay.response.status, 201);
    assert.equal(replay.data.id, first.data.id);
    assert.equal(replay.response.headers.get('idempotency-replayed'), 'true');
    const inbox = await request('/api/admin/inquiries', { headers: { Cookie: adminCookie } });
    assert.equal(inbox.response.status, 200);
    assert.equal(inbox.data.inquiries.length, 1);
  });

  await t.test('registration, session, profile, investment, dashboard, and logout work', async () => {
    const email = `investor-${Date.now()}@example.com`;
    const registered = await request('/api/auth/register', post({ name: 'Test Investor', email, password }));
    assert.equal(registered.response.status, 201);
    userCookie = registered.response.headers.get('set-cookie').split(';')[0];
    assert.equal(registered.data.user.email, email);
    const session = await request('/api/auth/session', { headers: { Cookie: userCookie } });
    assert.equal(session.data.user.name, 'Test Investor');
    const profile = await request('/api/profile', { method: 'PATCH', headers: { Cookie: userCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test Investor Updated', phone: '+1 555 0100', country: 'US' }) });
    assert.equal(profile.response.status, 200);
    assert.equal(profile.data.user.phone, '+1 555 0100');
    const investment = await request('/api/investments', post({ offeringId: 'core-residential', amount: 100000 }, userCookie));
    assert.equal(investment.response.status, 201);
    const dashboard = await request('/api/dashboard', { headers: { Cookie: userCookie } });
    assert.equal(dashboard.response.status, 200);
    assert.equal(dashboard.data.investments.length, 1);
    assert.equal(dashboard.data.user.name, 'Test Investor Updated');
    assert.equal((await request('/api/auth/logout', post({}, userCookie))).response.status, 200);
    assert.equal((await request('/api/dashboard', { headers: { Cookie: userCookie } })).response.status, 401);
    const login = await request('/api/auth/login', post({ email, password }));
    assert.equal(login.response.status, 200);
    assert.equal(login.data.user.name, 'Test Investor Updated');
  });
});
