const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { SqliteDatabase } = require('../api/_lib/database');
const { defaults, sanitizeConfig } = require('../api/_lib/config');
const { hashPassword, verifyPassword, safeMapUrl, safeExternalUrl, safeImageUrl } = require('../api/_lib/security');

const validInquiry = () => ({ name: 'Test Person', email: 'person@example.com', phone: '', country: 'Nigeria', message: 'I would like to arrange a viewing.' });
const highLimits = () => [
  { scope: 'test-ip', subject: 'one', limit: 20, windowMs: 3600000 },
  { scope: 'test-email', subject: 'two', limit: 20, windowMs: 3600000 }
];

test('neutral defaults contain no sample business content', () => {
  assert.equal(defaults.properties.length, 0);
  assert.equal(defaults.home.stats.length, 0);
  assert.equal(defaults.contact.social.length, 0);
  assert.equal(defaults.map.enabled, false);
  assert.equal(defaults.brand.name, 'Site name');
  const files = ['index.html', 'app.js', 'styles.css', 'README.md', 'HANDOFF.md', 'site-defaults.json'];
  for (const file of files) {
    const text = fs.readFileSync(path.join(__dirname, '..', file), 'utf8').toLowerCase();
    assert.ok(!text.includes('assets/'), `${file} contains a reference to old image assets`);
  }
});

test('configuration sanitizes active URLs and preserves neutral values', () => {
  const config = sanitizeConfig({
    brand: { name: 'Example', logo: 'javascript:alert(1)' },
    theme: { accent: 'red; color: red' },
    map: { enabled: true, embedUrl: 'https://example.com/not-a-map' },
    contact: { social: [{ label: 'Social', url: 'javascript:alert(1)', icon: 'data:image/svg+xml;base64,AA==' }] },
    properties: [{ id: 'one', name: 'Property', image: 'data:image/png;base64,AA==', url: 'https://example.com/listing' }]
  });
  assert.equal(config.brand.logo, '');
  assert.equal(config.theme.accent, defaults.theme.accent);
  assert.equal(config.map.embedUrl, '');
  assert.equal(config.contact.social.length, 0);
  assert.equal(config.properties[0].url, 'https://example.com/listing');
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
  await database.close();
});

test('database rate limits reject excess valid submissions', async () => {
  const database = new SqliteDatabase(':memory:');
  await database.init();
  const limits = [{ scope: 'limited', subject: 'same', limit: 1, windowMs: 3600000 }];
  const first = await database.submitInquiry({ key: '11111111-1111-4111-8111-111111111111', requestHash: 'one', inquiry: validInquiry(), limits });
  const second = await database.submitInquiry({ key: '22222222-2222-4222-8222-222222222222', requestHash: 'two', inquiry: validInquiry(), limits });
  assert.equal(first.status, 201);
  assert.equal(second.rateLimited, true);
  assert.ok(second.retryAfter > 0);
  assert.equal((await database.listInquiries()).length, 1);
  await database.close();
});

test('HTTP API protects inquiries and administration', async t => {
  process.env.NODE_ENV = 'test';
  process.env.SQLITE_PATH = ':memory:';
  process.env.RATE_LIMIT_SECRET = 'test-rate-secret';
  process.env.ADMIN_PASSWORD_HASH = await hashPassword('test-password');
  const { getDatabase } = require('../api/_lib/database');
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
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    const database = await getDatabase();
    if (database) await database.close();
  });

  await t.test('public configuration and health are available', async () => {
    const health = await request('/api/health');
    assert.equal(health.response.status, 200);
    assert.equal(health.data.database, 'sqlite');
    const config = await request('/api/config');
    assert.equal(config.response.status, 200);
    assert.equal(config.data.brand.name, 'Site name');
  });

  let inquiryId;
  await t.test('valid inquiry is stored and replayed', async () => {
    const payload = { ...validInquiry(), formStartedAt: Date.now() - 5000 };
    const key = '33333333-3333-4333-8333-333333333333';
    const options = { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(payload) };
    const first = await request('/api/inquiries', options);
    assert.equal(first.response.status, 201);
    inquiryId = first.data.id;
    const replay = await request('/api/inquiries', options);
    assert.equal(replay.response.status, 201);
    assert.equal(replay.data.id, inquiryId);
    assert.equal(replay.response.headers.get('idempotency-replayed'), 'true');
    const inbox = await request('/api/admin/inquiries');
    assert.equal(inbox.response.status, 401);
  });

  await t.test('honeypot and bad idempotency payloads are rejected', async () => {
    const payload = { ...validInquiry(), website: 'bot', formStartedAt: Date.now() - 5000 };
    const response = await request('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': '44444444-4444-4444-8444-444444444444' }, body: JSON.stringify(payload) });
    assert.equal(response.response.status, 400);
    const missing = await request('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    assert.equal(missing.response.status, 400);
  });

  let cookie;
  let csrf;
  await t.test('admin login, CSRF, config, and inbox work', async () => {
    const login = await request('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'test-password' }) });
    assert.equal(login.response.status, 200);
    cookie = login.response.headers.get('set-cookie').split(';')[0];
    csrf = login.data.csrfToken;
    const config = await request('/api/admin/config', { headers: { Cookie: cookie } });
    assert.equal(config.response.status, 200);
    const saved = await request('/api/admin/config', { method: 'PUT', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ config: { brand: { name: 'Updated site' } } }) });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.data.config.brand.name, 'Updated site');
    const inbox = await request('/api/admin/inquiries', { headers: { Cookie: cookie } });
    assert.equal(inbox.response.status, 200);
    assert.equal(inbox.data.inquiries.length, 1);
    const patch = await request('/api/admin/inquiries', { method: 'PATCH', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: inquiryId, status: 'read' }) });
    assert.equal(patch.response.status, 403);
    const allowed = await request('/api/admin/inquiries', { method: 'PATCH', headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: inquiryId, status: 'read' }) });
    assert.equal(allowed.response.status, 200);
  });
});
