const { randomUUID } = require('node:crypto');
const { hashToken } = require('./security');
const fs = require('node:fs');
const path = require('node:path');

function schemaFor(dialect) {
  const binaryType = dialect === 'postgres' ? 'BYTEA' : 'BLOB';
  return [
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
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_setup_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    token_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_accounts (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS user_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS investments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    offering_id TEXT NOT NULL,
    offering_name TEXT NOT NULL,
    amount TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested',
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
  `CREATE TABLE IF NOT EXISTS media_objects (
    key TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    data ${binaryType} NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS inquiries_created_at_idx ON inquiries (created_at)`,
  `CREATE INDEX IF NOT EXISTS admin_sessions_expires_idx ON admin_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS idempotency_expires_idx ON idempotency_keys (expires_at)`,
  `CREATE INDEX IF NOT EXISTS user_sessions_expires_idx ON user_sessions (expires_at)`,
  `CREATE INDEX IF NOT EXISTS investments_user_idx ON investments (user_id, created_at)`
  ];
}

const schemaStatements = schemaFor('postgres');
const sqliteSchemaStatements = schemaFor('sqlite');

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
    this.db.exec(sqliteSchemaStatements.join(';\n'));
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

const mediaMethods = {
  async saveMedia({ key, contentType, data }) {
    await this.query(
      `INSERT INTO media_objects (key, content_type, data, size, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [key, contentType, data, data.length, new Date().toISOString()]
    );
  },

  async getMedia(key) {
    const result = await this.query(
      'SELECT key, content_type, data, size FROM media_objects WHERE key = $1',
      [key]
    );
    const row = result.rows[0];
    if (!row) return null;
    const data = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
    return { key: row.key, contentType: row.content_type, data, size: Number(row.size) || data.length };
  }
};

const accountMethods = {
  async getAccount() {
    const result = await this.query('SELECT * FROM admin_account WHERE id = $1', [1]);
    return result.rows[0] || null;
  },

  async getSetupStatus() {
    const account = await this.getAccount();
    return { setupRequired: !account?.password_hash && !process.env.ADMIN_PASSWORD_HASH };
  },

  async createSetupToken({ tokenHash, expiresAt }) {
    await this.query(
      `INSERT INTO admin_setup_tokens (id, token_hash, expires_at, used_at, created_at)
       VALUES ($1, $2, $3, NULL, $4)
       ON CONFLICT (id) DO UPDATE SET token_hash = excluded.token_hash,
         expires_at = excluded.expires_at, used_at = NULL, created_at = excluded.created_at`,
      [1, tokenHash, expiresAt, new Date().toISOString()]
    );
  },

  async ensureSetupToken(tokenHash) {
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    await this.query(
      `INSERT INTO admin_setup_tokens (id, token_hash, expires_at, used_at, created_at)
       VALUES ($1, $2, $3, NULL, $4)
       ON CONFLICT (id) DO UPDATE SET token_hash = excluded.token_hash,
         expires_at = excluded.expires_at, used_at = NULL, created_at = excluded.created_at
       WHERE admin_setup_tokens.token_hash <> excluded.token_hash`,
      [1, tokenHash, expiresAt, now]
    );
  },

  async setupAdminPassword({ tokenHash = '', newPasswordHash, expectedEnvTokenHash = '' }) {
    return this.transaction(async query => {
      const now = new Date().toISOString();
      const currentResult = await query('SELECT * FROM admin_account WHERE id = $1', [1]);
      const current = currentResult.rows[0] || null;
      const configured = Boolean(current?.password_hash || process.env.ADMIN_PASSWORD_HASH);
      let tokenValid = false;
      if (tokenHash) {
        const tokenResult = await query(
          'SELECT token_hash FROM admin_setup_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2',
          [tokenHash, now]
        );
        tokenValid = tokenResult.rows.length > 0;
      }
      // With no administrator configured, the first visit performs the one-time
      // setup. Once configured, only a valid, unused setup token can replace it.
      if (configured && !tokenValid) return { error: 'invalid' };
      if (tokenHash && !tokenValid) return { error: 'invalid' };
      const result = await query(
        `INSERT INTO admin_account (id, password_hash, updated_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET
           password_hash = excluded.password_hash,
           updated_at = excluded.updated_at
         WHERE admin_account.password_hash IS NULL OR CAST($4 AS INTEGER) = 1
         RETURNING id`,
        [1, newPasswordHash, now, tokenValid ? 1 : 0]
      );
      if (!result.rows.length) return { error: 'invalid' };
      if (expectedEnvTokenHash) {
        if (tokenValid && tokenHash === expectedEnvTokenHash) {
          // Keep a used marker so a restart cannot reactivate this link.
          await query(
            'UPDATE admin_setup_tokens SET used_at = $1, expires_at = $1 WHERE token_hash = $2',
            [now, tokenHash]
          );
        } else {
          // First-time setup does not consume an unused environment link. If a
          // different token was just used, rotate to the configured link instead.
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          await query(
            `INSERT INTO admin_setup_tokens (id, token_hash, expires_at, used_at, created_at)
             VALUES ($1, $2, $3, NULL, $4)
             ON CONFLICT (id) DO UPDATE SET token_hash = excluded.token_hash,
               expires_at = excluded.expires_at, used_at = NULL, created_at = excluded.created_at
             WHERE admin_setup_tokens.token_hash <> excluded.token_hash`,
            [1, expectedEnvTokenHash, expiresAt, now]
          );
        }
        await query('DELETE FROM admin_setup_tokens WHERE token_hash <> $1', [expectedEnvTokenHash]);
      } else {
        await query('DELETE FROM admin_setup_tokens');
      }
      await query('DELETE FROM admin_sessions');
      return { ok: true };
    });
  },

  async createUser({ id, email, passwordHash, name, phone = '', country = '' }) {
    const now = new Date().toISOString();
    await this.query(
      `INSERT INTO user_accounts (id, email, password_hash, name, phone, country, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
      [id, email, passwordHash, name, phone, country, now]
    );
    return this.getUserById(id);
  },

  async getUserByEmail(email) {
    const result = await this.query('SELECT * FROM user_accounts WHERE email = $1', [String(email || '').toLowerCase()]);
    return result.rows[0] || null;
  },

  async getUserById(id) {
    const result = await this.query('SELECT * FROM user_accounts WHERE id = $1', [id]);
    return result.rows[0] || null;
  },

  async updateUserProfile({ id, name, phone = '', country = '' }) {
    const result = await this.query(
      'UPDATE user_accounts SET name = $1, phone = $2, country = $3, updated_at = $4 WHERE id = $5 RETURNING *',
      [name, phone, country, new Date().toISOString(), id]
    );
    return result.rows[0] || null;
  },

  async createUserSession({ tokenHash, userId, expiresAt }) {
    await this.query(
      'INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at) VALUES ($1, $2, $3, $4)',
      [tokenHash, userId, expiresAt, new Date().toISOString()]
    );
  },

  async getUserSession(tokenHash) {
    const result = await this.query(
      `SELECT s.token_hash, s.user_id, s.expires_at, u.*
       FROM user_sessions s JOIN user_accounts u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > $2`,
      [tokenHash, new Date().toISOString()]
    );
    return result.rows[0] || null;
  },

  async deleteUserSession(tokenHash) {
    await this.query('DELETE FROM user_sessions WHERE token_hash = $1', [tokenHash]);
  },

  async createInvestment({ id, userId, offeringId, offeringName, amount }) {
    await this.query(
      `INSERT INTO investments (id, user_id, offering_id, offering_name, amount, status, created_at)
       VALUES ($1, $2, $3, $4, $5, 'requested', $6)`,
      [id, userId, offeringId, offeringName, String(amount), new Date().toISOString()]
    );
  },

  async listInvestments(userId) {
    const result = await this.query(
      'SELECT id, offering_id, offering_name, amount, status, created_at FROM investments WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows;
  }
};

Object.assign(SqliteDatabase.prototype, mediaMethods);
Object.assign(PostgresDatabase.prototype, mediaMethods);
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
      const setupTokenHash = process.env.ADMIN_SETUP_TOKEN_HASH || (process.env.ADMIN_SETUP_TOKEN ? hashToken(process.env.ADMIN_SETUP_TOKEN) : '');
      if (setupTokenHash) await database.ensureSetupToken(setupTokenHash);
      return database;
    })().catch(error => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

module.exports = { getDatabase, SqliteDatabase, PostgresDatabase, schemaStatements, sqliteSchemaStatements };
