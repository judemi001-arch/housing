const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { defaults, sanitizeConfig, sanitizeSavedConfig, validatePageRoutes, publicConfigData, publicConfig } = require('../api/_lib/config');
const { hashToken } = require('../api/_lib/security');
const { isMediaKey, mediaKeyFromUrl, mediaUrl } = require('../api/_lib/media');
const { findLegacyImage } = require('../api/_lib/legacy-media');
const { MAX_IMAGE_BYTES, detectImage, uploadImage } = require('../api/_lib/storage');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const clone = value => JSON.parse(JSON.stringify(value));

function loadSchema() {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'admin-schema.js'), 'utf8'), context);
  return context.window.MIDLOCH_ADMIN_SECTIONS;
}

test('CMS schema covers every requested area and labels every input', () => {
  const sections = loadSchema();
  assert.ok(Array.isArray(sections));
  for (const id of ['brand', 'home', 'offerings', 'portfolio', 'about', 'contact', 'pages', 'resources']) {
    assert.ok(sections.some(section => section.id === id), `missing ${id} section`);
  }
  let fieldCount = 0;
  for (const section of sections) {
    assert.ok(section.title && section.description, `${section.id} section needs a title and description`);
    for (const field of section.fields || []) {
      fieldCount += 1;
      assert.ok(field.path && field.label && field.help, `${section.id} has an unlabeled or undescribed field`);
    }
    for (const collection of section.collections || []) {
      assert.ok(collection.path && collection.title && collection.description, `${section.id} collection needs guidance`);
      assert.equal(typeof collection.itemDefaults, 'object');
      for (const field of collection.fields || []) {
        fieldCount += 1;
        assert.ok(field.path && field.label && field.help, `${collection.path} has an unlabeled or undescribed field`);
      }
    }
  }
  assert.ok(fieldCount >= 100, `expected a full CMS schema, found ${fieldCount} fields`);
});

test('placeholder page copy has labeled admin controls and collection defaults', () => {
  const sections = loadSchema();
  const fields = sections.flatMap(section => section.fields || []);
  const paths = new Set(fields.map(field => field.path));
  for (const path of [
    'portfolio.title', 'portfolio.detailText', 'portfolio.emptyMessage',
    'about.storyTitle', 'about.approachText', 'team.emptyMessage', 'partners.emptyMessage',
    'offeringsIntro.emptyMessage', 'contact.formDescription', 'contact.form.requiredNote',
    'investors.resourcesText', 'investors.emptyMessage', 'faq.contactText', 'faq.emptyMessage',
    'legal.emptyMessage', 'legal.privacy.emptyMessage', 'legal.terms.emptyMessage',
    'legal.disclosure.emptyMessage'
  ]) assert.ok(paths.has(path), `missing admin field ${path}`);
  const collections = sections.flatMap(section => section.collections || []);
  const pages = collections.find(collection => collection.path === 'pages');
  assert.ok(pages.fields.some(field => field.path === 'emptyMessage'));
  assert.equal(pages.fields.find(field => field.path === 'title').customOnly, true);
  assert.notEqual(pages.fields.find(field => field.path === 'label').customOnly, true);
  assert.match(pages.itemDefaults.paragraphs[0], /Placeholder/);
  for (const path of ['properties', 'offerings', 'team.items', 'partners.items', 'investors.items', 'faq.items']) {
    const collection = collections.find(item => item.path === path);
    assert.ok(collection, `missing collection ${path}`);
    assert.ok(Object.keys(collection.itemDefaults).length > 0, `${path} needs placeholder defaults`);
  }
});

test('saved page content migrates without discarding new empty states', () => {
  const pages = clone(defaults.pages);
  pages.find(page => page.id === 'portfolio').title = 'Saved portfolio title';
  pages.find(page => page.id === 'about').title = 'Saved about title';
  const config = sanitizeConfig({
    pages,
    team: { items: [] },
    partners: { items: [{ name: 'Partner without a link', url: '' }] },
    legal: { privacy: { paragraphs: [], emptyMessage: 'Saved legal empty state' } }
  });
  assert.equal(config.portfolio.title, 'Saved portfolio title');
  assert.equal(config.about.title, 'Saved about title');
  assert.ok(config.portfolio.emptyMessage);
  assert.ok(config.about.emptyMessage);
  assert.equal(config.team.items.length, 0);
  assert.ok(config.team.emptyMessage);
  assert.equal(config.partners.items[0].name, 'Partner without a link');
  assert.equal(config.legal.privacy.emptyMessage, 'Saved legal empty state');
  assert.deepEqual(config.legal.privacy.paragraphs, []);

  const custom = sanitizeConfig({ pages: [...clone(defaults.pages), { id: 'guide', label: 'Guide', route: '/guide', paragraphs: [] }] });
  assert.equal(custom.pages.at(-1).emptyMessage, 'Placeholder custom page content. Add paragraphs in the admin.');
});

test('invalid legacy section shapes fall back to usable content', () => {
  assert.doesNotThrow(() => sanitizeConfig([]));
  const config = sanitizeConfig({
    about: 'old section', portfolio: 'old section', legal: { privacy: 'old section' },
    team: { items: 'old collection' }, properties: { old: true }, offerings: { old: true }
  });
  assert.equal(typeof config.about, 'object');
  assert.ok(config.about.title);
  assert.ok(config.about.paragraphs.length > 0);
  assert.equal(typeof config.portfolio, 'object');
  assert.ok(config.portfolio.emptyMessage);
  assert.equal(typeof config.legal.privacy, 'object');
  assert.ok(config.legal.privacy.paragraphs.length > 0);
  assert.ok(Array.isArray(config.team.items));
  assert.ok(config.team.emptyMessage);
  assert.ok(Array.isArray(config.properties));
  assert.ok(Array.isArray(config.offerings));
});

test('configuration preserves custom pages and safe uploaded media URLs', () => {
  const input = clone(defaults);
  const key = 'uploads/123e4567-e89b-42d3-a456-426614174000.png';
  input.brand.clientPortalUrl = 'javascript:alert(1)';
  input.properties = [{ id: 'sample', name: 'Sample', image: mediaUrl(key), details: ['One'], url: 'https://example.com/listing' }];
  input.pages.push({ id: 'guide', label: 'Guide', route: '/guide', visible: true, nav: true, footer: true, title: 'Guide title', paragraphs: ['Guide paragraph'], ctaLabel: 'Open guide', ctaUrl: '#/guide' });
  const config = sanitizeConfig(input);
  validatePageRoutes(config);
  assert.equal(config.brand.clientPortalUrl, '');
  assert.equal(config.properties[0].image, mediaUrl(key));
  assert.equal(config.pages.at(-1).route, '/guide');
  assert.deepEqual(config.pages.at(-1).paragraphs, ['Guide paragraph']);
  assert.equal(config.pages.at(-1).ctaUrl, '#/guide');
  assert.throws(() => validatePageRoutes({ pages: [{ id: 'one', route: '/same' }, { id: 'two', route: '/same' }] }), /unique/);
  assert.throws(() => validatePageRoutes({ pages: [{ id: 'login', route: '/login' }] }), /reserved/);

  const legacyData = `data:image/png;base64,${png.toString('base64')}`;
  const legacyPublic = publicConfig(sanitizeConfig({ images: { hero: legacyData } }));
  assert.match(legacyPublic.images.hero, /^\/api\/legacy-image\?hash=[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(legacyPublic).includes('data:image'));
  const legacyHash = new URL(legacyPublic.images.hero, 'http://local').searchParams.get('hash');
  assert.deepEqual(findLegacyImage({ images: { hero: legacyData } }, legacyHash).buffer, png);

  const largePng = Buffer.concat([png, Buffer.alloc(800000 - png.length)]);
  const largeData = `data:image/png;base64,${largePng.toString('base64')}`;
  const existing = clone(defaults);
  existing.images.hero = largeData;
  const restored = sanitizeSavedConfig(existing);
  assert.equal(restored.images.hero, largeData);
  const largePublic = publicConfig(restored);
  assert.match(largePublic.images.hero, /^\/api\/legacy-image\?hash=[a-f0-9]{64}$/);
  const largeHash = new URL(largePublic.images.hero, 'http://local').searchParams.get('hash');
  assert.deepEqual(findLegacyImage(publicConfigData(restored), largeHash).buffer, largePng);
  assert.throws(() => sanitizeConfig({ images: { hero: largeData } }), /too long/);
  const mediumData = `data:image/png;base64,${Buffer.alloc(600000, 1).toString('base64')}`;
  assert.equal(sanitizeConfig({ images: { hero: mediumData } }).images.hero, '');
});

test('media keys and image signatures reject unsafe or invalid input', () => {
  const key = 'uploads/123e4567-e89b-42d3-a456-426614174000.png';
  assert.equal(isMediaKey(key), true);
  assert.equal(isMediaKey('../secret.png'), false);
  assert.equal(isMediaKey('uploads/a//b.png'), false);
  assert.equal(mediaKeyFromUrl(mediaUrl(key)), key);
  assert.equal(mediaKeyFromUrl(`${mediaUrl(key)}&extra=1`), '');
  assert.equal(detectImage(png).contentType, 'image/png');
  assert.equal(detectImage(Buffer.from('not an image')), null);
});

test('image upload enforces the size limit before storage', async () => {
  await assert.rejects(() => uploadImage({ contentType: 'image/png', data: Buffer.alloc(MAX_IMAGE_BYTES + 1).toString('base64') }), /3 MB/);
});

test('authenticated CMS media routes use database storage', async t => {
  const names = ['NODE_ENV', 'SQLITE_PATH', 'POSTGRES_URL', 'DATABASE_URL', 'ADMIN_API_TOKEN_HASH', 'RATE_LIMIT_SECRET', 'ALLOWED_ORIGINS'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  process.env.NODE_ENV = 'test';
  process.env.SQLITE_PATH = ':memory:';
  process.env.RATE_LIMIT_SECRET = 'cms-test-secret';
  process.env.ADMIN_API_TOKEN_HASH = hashToken('cms-test-api-token');
  for (const name of ['POSTGRES_URL', 'DATABASE_URL', 'ALLOWED_ORIGINS']) delete process.env[name];

  const { createServer } = require('../server');
  const { getDatabase } = require('../api/_lib/database');
  const app = createServer();
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  const request = async (route, options = {}) => {
    const response = await fetch(base + route, options);
    const body = Buffer.from(await response.arrayBuffer());
    let data = {};
    try { data = JSON.parse(body.toString('utf8')); } catch (error) {}
    return { response, data, body };
  };
  const authorization = { Authorization: 'Bearer cms-test-api-token', 'Content-Type': 'application/json' };
  t.after(async () => {
    await new Promise(resolve => app.close(resolve));
    const database = await getDatabase();
    if (database) await database.close();
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  });

  const unauthorized = await request('/api/admin/media', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: png.toString('base64') }) });
  assert.equal(unauthorized.response.status, 401);
  const wrongToken = await request('/api/admin/media', { method: 'POST', headers: { ...authorization, Authorization: 'Bearer wrong' }, body: JSON.stringify({ data: png.toString('base64') }) });
  assert.equal(wrongToken.response.status, 401);

  const legacyData = `data:image/png;base64,${png.toString('base64')}`;
  const saved = await request('/api/admin/config', { method: 'PUT', headers: authorization, body: JSON.stringify({ config: { brand: { name: 'API Managed Midloch' }, images: { hero: legacyData } } }) });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.data.config.brand.name, 'API Managed Midloch');
  assert.equal(saved.data.config.images.hero, legacyData);
  const publicResponse = await request('/api/config');
  assert.equal(publicResponse.data.brand.name, 'API Managed Midloch');
  assert.match(publicResponse.data.images.hero, /^\/api\/legacy-image\?hash=[a-f0-9]{64}$/);
  assert.match(publicResponse.response.headers.get('cache-control') || '', /must-revalidate/);
  const legacyImage = await request(publicResponse.data.images.hero);
  assert.equal(legacyImage.response.status, 200);
  assert.equal(legacyImage.response.headers.get('content-type'), 'image/png');
  assert.deepEqual(legacyImage.body, png);
  const etag = publicResponse.response.headers.get('etag');
  assert.ok(etag);
  const revalidated = await fetch(base + '/api/config', { headers: { 'If-None-Match': etag } });
  assert.equal(revalidated.status, 304);
  await revalidated.arrayBuffer();

  const database = await getDatabase();
  const mediaCount = async () => Number((await database.query('SELECT COUNT(*) AS count FROM media_objects')).rows[0].count);
  const existing = await database.getConfig();
  const legacyLargePng = Buffer.concat([png, Buffer.alloc(800000 - png.length)]);
  existing.images.hero = `data:image/png;base64,${legacyLargePng.toString('base64')}`;
  await database.saveConfig(existing);
  const largePublicResponse = await request('/api/config');
  assert.match(largePublicResponse.data.images.hero, /^\/api\/legacy-image\?hash=[a-f0-9]{64}$/);
  const largeLegacyImage = await request(largePublicResponse.data.images.hero);
  assert.equal(largeLegacyImage.response.status, 200);
  assert.deepEqual(largeLegacyImage.body, legacyLargePng);

  const uploaded = await request('/api/admin/media', { method: 'POST', headers: authorization, body: JSON.stringify({ filename: '../../not-a-key.png', contentType: 'image/png', data: png.toString('base64') }) });
  assert.equal(uploaded.response.status, 201);
  assert.match(uploaded.data.key, /^uploads\/.+\.png$/);
  assert.ok(!uploaded.data.key.includes('..'));
  assert.equal(await mediaCount(), 1);
  const stored = await database.getMedia(uploaded.data.key);
  assert.equal(stored.contentType, 'image/png');
  assert.deepEqual(stored.data, png);

  const image = await request(uploaded.data.url);
  assert.equal(image.response.status, 200);
  assert.equal(image.response.headers.get('content-type'), 'image/png');
  assert.deepEqual(image.body, png);

  const largePng = Buffer.concat([png, Buffer.alloc(MAX_IMAGE_BYTES - png.length)]);
  assert.equal(largePng.length, MAX_IMAGE_BYTES);
  const largeUpload = await request('/api/admin/media', { method: 'POST', headers: authorization, body: JSON.stringify({ filename: 'large.png', contentType: 'image/png', data: largePng.toString('base64') }) });
  assert.equal(largeUpload.response.status, 201);
  assert.equal(await mediaCount(), 2);
  const storedLarge = await database.getMedia(largeUpload.data.key);
  assert.equal(storedLarge.size, MAX_IMAGE_BYTES);
  assert.deepEqual(storedLarge.data, largePng);

  const invalid = await request('/api/admin/media', { method: 'POST', headers: authorization, body: JSON.stringify({ contentType: 'image/png', data: Buffer.from('not an image').toString('base64') }) });
  assert.equal(invalid.response.status, 400);
  assert.equal(await mediaCount(), 2);
});
