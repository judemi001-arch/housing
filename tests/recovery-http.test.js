const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, hashToken } = require('../api/_lib/security');

const recoveryCode = 'AAAA-BBBB-CCCC-DDDD-EEEE';

test('HTTP recovery supports safe email links and one-time password resets', async t => {
  const envKeys = ['NODE_ENV', 'SQLITE_PATH', 'POSTGRES_URL', 'DATABASE_URL', 'VERCEL', 'VERCEL_URL', 'PUBLIC_SITE_URL', 'ADMIN_EMAIL', 'ADMIN_PASSWORD_HASH', 'ADMIN_RECOVERY_CODE_HASH', 'RATE_LIMIT_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM'];
  const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  const originalFetch = global.fetch;
  const emailRequests = [];

  process.env.NODE_ENV = 'production';
  process.env.SQLITE_PATH = ':memory:';
  delete process.env.POSTGRES_URL;
  delete process.env.DATABASE_URL;
  delete process.env.VERCEL;
  delete process.env.VERCEL_URL;
  delete process.env.PUBLIC_SITE_URL;
  process.env.ADMIN_EMAIL = 'admin@example.com';
  process.env.ADMIN_PASSWORD_HASH = await hashPassword('initial-password');
  process.env.ADMIN_RECOVERY_CODE_HASH = hashToken(recoveryCode);
  process.env.RATE_LIMIT_SECRET = 'recovery-test-rate-secret';
  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.EMAIL_FROM = 'recovery@example.com';

  global.fetch = async (input, options) => {
    if (String(input) === 'https://api.resend.com/emails') {
      emailRequests.push(options);
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return originalFetch(input, options);
  };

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
  const postJson = (route, payload, headers = {}) => request(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload)
  });

  t.after(async () => {
    await new Promise(resolve => {
      server.close(resolve);
      if (server.closeAllConnections) server.closeAllConnections();
    });
    try {
      const database = await getDatabase();
      if (database) await database.close();
    } catch (error) {}
    global.fetch = originalFetch;
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  });

  process.env.RESEND_API_KEY = '';
  process.env.EMAIL_FROM = '';
  const unconfigured = await postJson('/api/admin/recover-email', { email: 'admin@example.com' });
  assert.equal(unconfigured.response.status, 503);
  assert.equal(unconfigured.data.code, 'email_not_configured');
  assert.match(unconfigured.data.error, /recovery code/i);

  process.env.RESEND_API_KEY = 'test-resend-key';
  process.env.EMAIL_FROM = 'recovery@example.com';
  const poisonedHost = await postJson('/api/admin/recover-email', { email: 'admin@example.com' }, { 'X-Forwarded-Host': 'attacker.example' });
  assert.equal(poisonedHost.response.status, 503);
  assert.equal(poisonedHost.data.code, 'recovery_url_unconfigured');
  assert.equal(emailRequests.length, 0);

  process.env.PUBLIC_SITE_URL = base;
  const requested = await postJson('/api/admin/recover-email', { email: 'admin@example.com' });
  assert.equal(requested.response.status, 200);
  assert.deepEqual(requested.data, { ok: true });
  assert.equal(emailRequests.length, 1);
  const emailBody = JSON.parse(emailRequests[0].body);
  assert.deepEqual(emailBody.to, ['admin@example.com']);
  const linkMatch = emailBody.text.match(/Use this single-use link within 30 minutes:\n(\S+)/);
  assert.ok(linkMatch, 'recovery email contains a link');
  const recoveryUrl = new URL(linkMatch[1]);
  assert.equal(recoveryUrl.origin, new URL(base).origin);
  const token = recoveryUrl.hash.split('/').pop();
  assert.ok(token.length >= 16);

  const initialLogin = await postJson('/api/admin/login', { password: 'initial-password' });
  assert.equal(initialLogin.response.status, 200);
  const oldCookie = initialLogin.response.headers.get('set-cookie').split(';')[0];

  const tokenReset = await postJson('/api/admin/recover', { token, newPassword: 'email-new-password' });
  assert.equal(tokenReset.response.status, 200);
  const replayedToken = await postJson('/api/admin/recover', { token, newPassword: 'replay-password' });
  assert.equal(replayedToken.response.status, 400);
  const revokedSession = await request('/api/admin/config', { headers: { Cookie: oldCookie } });
  assert.equal(revokedSession.response.status, 401);
  const oldPassword = await postJson('/api/admin/login', { password: 'initial-password' });
  assert.equal(oldPassword.response.status, 401);
  const emailPassword = await postJson('/api/admin/login', { password: 'email-new-password' });
  assert.equal(emailPassword.response.status, 200);

  const wrongCode = await postJson('/api/admin/recover', { recoveryCode: 'XXXX-XXXX-XXXX-XXXX-XXXX', newPassword: 'wrong-code-password' });
  assert.equal(wrongCode.response.status, 400);
  const codeReset = await postJson('/api/admin/recover', { recoveryCode, newPassword: 'final-password' });
  assert.equal(codeReset.response.status, 200);
  const replayedCode = await postJson('/api/admin/recover', { recoveryCode, newPassword: 'another-password' });
  assert.equal(replayedCode.response.status, 400);
  const finalLogin = await postJson('/api/admin/login', { password: 'final-password' });
  assert.equal(finalLogin.response.status, 200);
});
