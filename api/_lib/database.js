const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS site_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    config TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS inquiries (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_account (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT,
    recovery_email TEXT,
    recovery_code_hash TEXT,
    recovery_code_used_at TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_recovery_tokens (
    token_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    csrf_token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    scope TEXT NOT NULL,
    subject TEXT NOT NULL,
    window_start TEXT NOT NULL,
    count INTEGER NOT NULL,
    PRIMARY KEY (scope, subject, window_start)
  )`,
  `CREATE TABLE IF NOT EXISTS idempotency_keys (
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    response_status INTEGER NOT NULL,
    response_body TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (scope, key)
  )`,
  `CREATE INDEX IF NOT EXISTS inquiries_created_at_idx ON inquiries (created_at)`,
  `CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idempotency_expires_idx ON idempotency_keys (expires_at)`,
  `CREATE INDEX IF NOT EXISTS recovery_tokens_expires_idx ON admin_recovery_tokens (expires_at)`
];

function sqliteParameters(sql, params) {
  const ordered = [];
  const converted = sql.replace(/\$(\d+)/g, (match, index) => {
    ordered.push(params[Number(index) - 1]);
    return '?';
  });
  return { sql: converted, params: ordered };
}

function isUniqueViolation(error) {
  return error && (
    error.code === '23505' ||
    error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
    /UNIQUE constraint failed/i.test(error.message || '')
  );
}

class SqliteDatabase {
  constructor(filename) {
    const { DatabaseSync } = require('node:sqlite');
    this.dialect = 'sqlite';
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (filename !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL;');
    this.transactionQueue = Promise.resolve();
  }

  async query(sql, params = []) {
    const converted = sqliteParameters(sql, params);
    const statement = this.db.prepare(converted.sql);
    if (/^\s*(SELECT|WITH)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
      const rows = statement.all(...converted.params);
      return { rows, rowCount: rows.length };
    }
    const result = statement.run(...converted.params);
    return { rows: [], rowCount: Number(result.changes) };
  }

  async transaction(work) {
    const run = async () => {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await work((sql, params) => this.query(sql, params));
        this.db.exec('COMMIT');
        return result;
      } catch (error) {
        try { this.db.exec('ROLLBACK'); } catch (rollbackError) {}
        throw error;
      }
    };
    const queued = this.transactionQueue.then(run, run);
    this.transactionQueue = queued.catch(() => {});
    return queued;
  }

  async init() {
    this.db.exec(schemaStatements.join(';\n'));
  }

  async getConfig() {
    const result = await this.query('SELECT config FROM site_config WHERE id = $1', [1]);
    if (!result.rows.length) return null;
    try { return JSON.parse(result.rows[0].config); } catch (error) { return null; }
  }

  async saveConfig(config) {
    await this.query(
      `INSERT INTO site_config (id, config, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
      [1, JSON.stringify(config), new Date().toISOString()]
    );
    return config;
  }

  async getSession(tokenHash) {
    const result = await this.query(
      'SELECT token_hash, csrf_token, expires_at FROM admin_sessions WHERE token_hash = $1 AND expires_at > $2',
      [tokenHash, new Date().toISOString()]
    );
    return result.rows[0] || null;
  }

  async createSession(session) {
    await this.query(
      'INSERT INTO admin_sessions (token_hash, csrf_token, expires_at, created_at) VALUES ($1, $2, $3, $4)',
      [session.tokenHash, session.csrfToken, session.expiresAt, new Date().toISOString()]
    );
  }

  async deleteSession(tokenHash) {
    await this.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
  }

  async getIdempotency(scope, key) {
    const result = await this.query(
      'SELECT * FROM idempotency_keys WHERE scope = $1 AND key = $2 AND expires_at > $3',
      [scope, key, new Date().toISOString()]
    );
    return result.rows[0] || null;
  }

  async _getIdempotency(query, scope, key) {
    const result = await query('SELECT * FROM idempotency_keys WHERE scope = $1 AND key = $2 AND expires_at > $3', [scope, key, new Date().toISOString()]);
    return result.rows[0] || null;
  }

  _idempotentResult(existing, requestHash) {
    if (existing.request_hash !== requestHash) return { conflict: true };
    let body;
    try { body = JSON.parse(existing.response_body); } catch (error) { body = { ok: true }; }
    return { status: existing.response_status, body, replayed: true };
  }

  async _consumeLimit(query, limit) {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / limit.windowMs) * limit.windowMs).toISOString();
    const result = await query(
      `INSERT INTO rate_limits (scope, subject, window_start, count) VALUES ($1, $2, $3, 1)
       ON CONFLICT (scope, subject, window_start) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`,
      [limit.scope, limit.subject, windowStart]
    );
    const count = Number(result.rows[0].count);
    const windowEnd = new Date(new Date(windowStart).getTime() + limit.windowMs).getTime();
    return { allowed: count <= limit.limit, retryAfter: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
  }

  async submitInquiry({ key, requestHash, inquiry, limits }) {
    const scope = 'inquiry';
    try {
      return await this.transaction(async query => {
        await query('DELETE FROM idempotency_keys WHERE expires_at <= $1', [new Date().toISOString()]);
        const existing = await this._getIdempotency(query, scope, key);
        if (existing) return this._idempotentResult(existing, requestHash);

        for (const limit of limits) {
          const result = await this._consumeLimit(query, limit);
          if (!result.allowed) return { rateLimited: true, retryAfter: result.retryAfter };
        }

        const id = randomUUID();
        const now = new Date().toISOString();
        await query(
          `INSERT INTO inquiries (id, name, email, phone, country, message, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'new', $7)`,
          [id, inquiry.name, inquiry.email, inquiry.phone, inquiry.country, inquiry.message, now]
        );
        const body = { ok: true, id };
        await query(
          `INSERT INTO idempotency_keys
            (scope, key, request_hash, response_status, response_body, expires_at, created_at)
           VALUES ($1, $2, $3, 201, $4, $5, $6)`,
          [scope, key, requestHash, JSON.stringify(body), new Date(Date.now() + 86400000).toISOString(), now]
        );
        return { status: 201, body, replayed: false };
      });
    } catch (error) {
      // A concurrent request can win the unique key after the first read.
      if (isUniqueViolation(error)) {
        const existing = await this.getIdempotency(scope, key);
        if (existing) return this._idempotentResult(existing, requestHash);
      }
      throw error;
    }
  }

  async listInquiries(limit = 100, offset = 0) {
    const result = await this.query(
      'SELECT id, name, email, phone, country, message, status, created_at FROM inquiries ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows;
  }

  async updateInquiryStatus(id, status) {
    const result = await this.query(
      'UPDATE inquiries SET status = $1 WHERE id = $2 RETURNING id',
      [status, id]
    );
    return result.rows[0] || null;
  }

  async deleteInquiry(id) {
    const result = await this.query('DELETE FROM inquiries WHERE id = $1 RETURNING id', [id]);
    return result.rows[0] || null;
  }

  async close() {
    this.db.close();
  }
}

class PostgresDatabase {
  constructor(connectionString) {
    const { Pool } = require('pg');
    this.dialect = 'postgres';
    const ssl = /sslmode=require/i.test(connectionString) || process.env.POSTGRES_SSL === 'true'
      ? { rejectUnauthorized: false }
      : undefined;
    this.pool = new Pool({ connectionString, ssl, max: 5, idleTimeoutMillis: 10000 });
  }

  async query(sql, params = []) {
    return this.pool.query(sql, params);
  }

  async transaction(work) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work((sql, params) => client.query(sql, params));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch (rollbackError) {}
      throw error;
    } finally {
      client.release();
    }
  }

  async init() {
    for (const statement of schemaStatements) await this.query(statement);
  }

  async getConfig() {
    const result = await this.query('SELECT config FROM site_config WHERE id = $1', [1]);
    if (!result.rows.length) return null;
    try { return JSON.parse(result.rows[0].config); } catch (error) { return null; }
  }

  async saveConfig(config) {
    await this.query(
      `INSERT INTO site_config (id, config, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`,
      [1, JSON.stringify(config), new Date().toISOString()]
    );
    return config;
  }

  async getSession(tokenHash) {
    const result = await this.query(
      'SELECT token_hash, csrf_token, expires_at FROM admin_sessions WHERE token_hash = $1 AND expires_at > $2',
      [tokenHash, new Date().toISOString()]
    );
    return result.rows[0] || null;
  }

  async createSession(session) {
    await this.query(
      'INSERT INTO admin_sessions (token_hash, csrf_token, expires_at, created_at) VALUES ($1, $2, $3, $4)',
      [session.tokenHash, session.csrfToken, session.expiresAt, new Date().toISOString()]
    );
  }

  async deleteSession(tokenHash) {
    await this.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
  }

  async getIdempotency(scope, key) {
    const result = await this.query('SELECT * FROM idempotency_keys WHERE scope = $1 AND key = $2 AND expires_at > $3', [scope, key, new Date().toISOString()]);
    return result.rows[0] || null;
  }

  async _getIdempotency(query, scope, key) {
    const result = await query('SELECT * FROM idempotency_keys WHERE scope = $1 AND key = $2 AND expires_at > $3', [scope, key, new Date().toISOString()]);
    return result.rows[0] || null;
  }

  _idempotentResult(existing, requestHash) {
    if (existing.request_hash !== requestHash) return { conflict: true };
    let body;
    try { body = JSON.parse(existing.response_body); } catch (error) { body = { ok: true }; }
    return { status: existing.response_status, body, replayed: true };
  }

  async _consumeLimit(query, limit) {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / limit.windowMs) * limit.windowMs).toISOString();
    const result = await query(
      `INSERT INTO rate_limits (scope, subject, window_start, count) VALUES ($1, $2, $3, 1)
       ON CONFLICT (scope, subject, window_start) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`,
      [limit.scope, limit.subject, windowStart]
    );
    const count = Number(result.rows[0].count);
    const windowEnd = new Date(new Date(windowStart).getTime() + limit.windowMs).getTime();
    return { allowed: count <= limit.limit, retryAfter: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
  }

  async submitInquiry({ key, requestHash, inquiry, limits }) {
    const scope = 'inquiry';
    try {
      return await this.transaction(async query => {
        await query('DELETE FROM idempotency_keys WHERE expires_at <= $1', [new Date().toISOString()]);
        const existing = await this._getIdempotency(query, scope, key);
        if (existing) return this._idempotentResult(existing, requestHash);
        for (const limit of limits) {
          const result = await this._consumeLimit(query, limit);
          if (!result.allowed) return { rateLimited: true, retryAfter: result.retryAfter };
        }
        const id = randomUUID();
        const now = new Date().toISOString();
        await query(
          `INSERT INTO inquiries (id, name, email, phone, country, message, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'new', $7)`,
          [id, inquiry.name, inquiry.email, inquiry.phone, inquiry.country, inquiry.message, now]
        );
        const body = { ok: true, id };
        await query(
          `INSERT INTO idempotency_keys (scope, key, request_hash, response_status, response_body, expires_at, created_at)
           VALUES ($1, $2, $3, 201, $4, $5, $6)`,
          [scope, key, requestHash, JSON.stringify(body), new Date(Date.now() + 86400000).toISOString(), now]
        );
        return { status: 201, body, replayed: false };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const existing = await this.getIdempotency(scope, key);
        if (existing) return this._idempotentResult(existing, requestHash);
      }
      throw error;
    }
  }

  async listInquiries(limit = 100, offset = 0) {
    const result = await this.query(
      'SELECT id, name, email, phone, country, message, status, created_at FROM inquiries ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows;
  }

  async updateInquiryStatus(id, status) {
    const result = await this.query('UPDATE inquiries SET status = $1 WHERE id = $2 RETURNING id', [status, id]);
    return result.rows[0] || null;
  }

  async deleteInquiry(id) {
    const result = await this.query('DELETE FROM inquiries WHERE id = $1 RETURNING id', [id]);
    return result.rows[0] || null;
  }

  async close() {
    await this.pool.end();
  }
}

const accountMethods = {
  async getAccount() {
    const result = await this.query('SELECT * FROM admin_account WHERE id = $1', [1]);
    return result.rows[0] || null;
  },

  async getRecoveryEmail() {
    const account = await this.getAccount();
    return account?.recovery_email || process.env.ADMIN_EMAIL || '';
  },

  async resetPasswordWithCode({ codeHash, newPasswordHash, expectedEnvHash }) {
    return this.transaction(async query => {
      const currentResult = await query('SELECT * FROM admin_account WHERE id = $1', [1]);
      const current = currentResult.rows[0] || null;
      const currentCodeHash = current?.recovery_code_hash || '';
      const envCodeHash = expectedEnvHash || '';
      // A newly configured environment hash may replace an already-used code.
      // The database hash remains authoritative until that rotation occurs.
      const rotatingEnvCode = Boolean(envCodeHash && currentCodeHash && envCodeHash !== currentCodeHash);
      if (current?.recovery_code_used_at && !rotatingEnvCode) return { error: 'used' };
      const expected = rotatingEnvCode ? envCodeHash : (currentCodeHash || envCodeHash);
      if (!expected || expected !== codeHash) return { error: 'invalid' };
      const now = new Date().toISOString();
      const email = current?.recovery_email || process.env.ADMIN_EMAIL || '';
      const rotationHash = rotatingEnvCode ? envCodeHash : null;
      // The conditional upsert makes each code single-use, including during
      // concurrent attempts and while rotating an expired/used code.
      const result = await query(
        `INSERT INTO admin_account
          (id, password_hash, recovery_email, recovery_code_hash, recovery_code_used_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO UPDATE SET
           password_hash = excluded.password_hash,
           recovery_email = COALESCE(admin_account.recovery_email, excluded.recovery_email),
           recovery_code_hash = excluded.recovery_code_hash,
           recovery_code_used_at = excluded.recovery_code_used_at,
           updated_at = excluded.updated_at
         WHERE (
           admin_account.recovery_code_used_at IS NULL
           AND (admin_account.recovery_code_hash IS NULL OR admin_account.recovery_code_hash = excluded.recovery_code_hash)
         ) OR (
           $7 IS NOT NULL
           AND (admin_account.recovery_code_hash IS NULL OR admin_account.recovery_code_hash <> $7)
         )
         RETURNING id`,
        [1, newPasswordHash, email, codeHash, now, now, rotationHash]
      );
      if (!result.rows.length) return { error: 'invalid' };
      await query('DELETE FROM admin_sessions');
      return { ok: true };
    });
  },

  async createRecoveryToken({ tokenHash, email, expiresAt }) {
    await this.query(
      'INSERT INTO admin_recovery_tokens (token_hash, email, expires_at, used_at, created_at) VALUES ($1, $2, $3, NULL, $4)',
      [tokenHash, email, expiresAt, new Date().toISOString()]
    );
  },

  async resetPasswordWithToken({ tokenHash, newPasswordHash }) {
    return this.transaction(async query => {
      const now = new Date().toISOString();
      const result = await query(
        `UPDATE admin_recovery_tokens SET used_at = $1
         WHERE token_hash = $2 AND used_at IS NULL AND expires_at > $3
         RETURNING email`,
        [now, tokenHash, now]
      );
      if (!result.rows.length) return { error: 'invalid' };
      const email = result.rows[0].email;
      await query(
        `INSERT INTO admin_account (id, password_hash, recovery_email, updated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO UPDATE SET
           password_hash = excluded.password_hash,
           recovery_email = excluded.recovery_email,
           updated_at = excluded.updated_at`,
        [1, newPasswordHash, email, now]
      );
      await query('DELETE FROM admin_sessions');
      return { ok: true };
    });
  },

  async deleteRecoveryToken(tokenHash) {
    await this.query('DELETE FROM admin_recovery_tokens WHERE token_hash = $1', [tokenHash]);
  }
};

Object.assign(SqliteDatabase.prototype, accountMethods);
Object.assign(PostgresDatabase.prototype, accountMethods);

let databasePromise = null;

async function getDatabase() {
  if (!databasePromise) {
    databasePromise = (async () => {
      const connectionString = process.env.NODE_ENV === 'test' ? '' : (process.env.POSTGRES_URL || process.env.DATABASE_URL);
      const sqliteAllowed = process.env.NODE_ENV === 'test' || !process.env.VERCEL;
      let database;
      if (connectionString) {
        database = new PostgresDatabase(connectionString);
      } else if (sqliteAllowed && (process.env.SQLITE_PATH || process.env.NODE_ENV !== 'production')) {
        const filename = process.env.SQLITE_PATH || path.join(process.cwd(), '.data', 'housing.sqlite');
        if (filename !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
        database = new SqliteDatabase(filename);
      } else {
        return null;
      }
      await database.init();
      return database;
    })().catch(error => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

module.exports = { getDatabase, SqliteDatabase, PostgresDatabase, schemaStatements };
