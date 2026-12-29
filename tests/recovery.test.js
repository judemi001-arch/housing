const test = require('node:test');
const assert = require('node:assert/strict');
const { SqliteDatabase } = require('../api/_lib/database');
const { hashToken } = require('../api/_lib/security');
const { validSecret } = require('../api/admin/recover');

const code = 'AAAA-BBBB-CCCC-DDDD-EEEE';
const future = () => new Date(Date.now() + 3600000).toISOString();

test('recovery code resets once and revokes existing sessions', async () => {
  process.env.ADMIN_RECOVERY_CODE_HASH = hashToken(code);
  process.env.ADMIN_EMAIL = 'admin@example.com';
  const database = new SqliteDatabase(':memory:');
  await database.init();
  await database.createSession({ tokenHash: 'old-session', csrfToken: 'csrf', expiresAt: future() });
  const wrong = await database.resetPasswordWithCode({ codeHash: hashToken('wrong-code'), newPasswordHash: 'new-hash', expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH });
  assert.equal(wrong.error, 'invalid');
  const reset = await database.resetPasswordWithCode({ codeHash: hashToken(code), newPasswordHash: 'new-hash', expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH });
  assert.equal(reset.ok, true);
  assert.equal((await database.getAccount()).password_hash, 'new-hash');
  assert.equal(await database.getSession('old-session'), null);
  const replay = await database.resetPasswordWithCode({ codeHash: hashToken(code), newPasswordHash: 'other-hash', expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH });
  assert.equal(replay.error, 'used');
  await database.close();
});

test('concurrent use of the initial recovery code cannot reset twice', async () => {
  process.env.ADMIN_RECOVERY_CODE_HASH = hashToken(code);
  const database = new SqliteDatabase(':memory:');
  await database.init();
  const results = await Promise.all([
    database.resetPasswordWithCode({ codeHash: hashToken(code), newPasswordHash: 'one', expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH }),
    database.resetPasswordWithCode({ codeHash: hashToken(code), newPasswordHash: 'two', expectedEnvHash: process.env.ADMIN_RECOVERY_CODE_HASH })
  ]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(results.filter(result => result.error).length, 1);
  await database.close();
});

test('a rotated recovery code works once and invalidates the old code', async () => {
  const oldCode = 'OLD1-OLD2-OLD3-OLD4-OLD5';
  const newCode = 'NEW1-NEW2-NEW3-NEW4-NEW5';
  const oldHash = hashToken(oldCode);
  const newHash = hashToken(newCode);
  const database = new SqliteDatabase(':memory:');
  await database.init();
  const initial = await database.resetPasswordWithCode({ codeHash: oldHash, newPasswordHash: 'initial-new-hash', expectedEnvHash: oldHash });
  assert.equal(initial.ok, true);
  const oldAfterRotation = await database.resetPasswordWithCode({ codeHash: oldHash, newPasswordHash: 'old-code-hash', expectedEnvHash: newHash });
  assert.equal(oldAfterRotation.error, 'invalid');
  const rotated = await database.resetPasswordWithCode({ codeHash: newHash, newPasswordHash: 'rotated-new-hash', expectedEnvHash: newHash });
  assert.equal(rotated.ok, true);
  assert.equal((await database.getAccount()).password_hash, 'rotated-new-hash');
  const replay = await database.resetPasswordWithCode({ codeHash: newHash, newPasswordHash: 'replay-hash', expectedEnvHash: newHash });
  assert.equal(replay.error, 'used');
  await database.close();
});

test('recovery values accept base64url tokens without accepting malformed values', () => {
  assert.equal(validSecret('-abcdefghijklmnop'), true);
  assert.equal(validSecret('_abcdefghijklmnop'), true);
  assert.equal(validSecret('short'), false);
  assert.equal(validSecret('contains space'), false);
});

test('email recovery tokens expire and are single-use', async () => {
  const database = new SqliteDatabase(':memory:');
  await database.init();
  const tokenHash = hashToken('email-token');
  await database.createRecoveryToken({ tokenHash, email: 'admin@example.com', expiresAt: future() });
  const reset = await database.resetPasswordWithToken({ tokenHash, newPasswordHash: 'email-new-hash' });
  assert.equal(reset.ok, true);
  assert.equal((await database.getAccount()).recovery_email, 'admin@example.com');
  const replay = await database.resetPasswordWithToken({ tokenHash, newPasswordHash: 'other' });
  assert.equal(replay.error, 'invalid');
  const expiredHash = hashToken('expired-token');
  await database.createRecoveryToken({ tokenHash: expiredHash, email: 'admin@example.com', expiresAt: new Date(Date.now() - 1000).toISOString() });
  const expired = await database.resetPasswordWithToken({ tokenHash: expiredHash, newPasswordHash: 'other' });
  assert.equal(expired.error, 'invalid');
  await database.close();
});

test('concurrent email token use cannot reset twice', async () => {
  const database = new SqliteDatabase(':memory:');
  await database.init();
  const tokenHash = hashToken('concurrent-email-token');
  await database.createRecoveryToken({ tokenHash, email: 'admin@example.com', expiresAt: future() });
  const results = await Promise.all([
    database.resetPasswordWithToken({ tokenHash, newPasswordHash: 'one' }),
    database.resetPasswordWithToken({ tokenHash, newPasswordHash: 'two' })
  ]);
  assert.equal(results.filter(result => result.ok).length, 1);
  assert.equal(results.filter(result => result.error).length, 1);
  await database.close();
});
