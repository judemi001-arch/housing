async function consumeRateLimit(database, { scope, subject, limit, windowMs }) {
  return database.transaction(async query => {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / windowMs) * windowMs).toISOString();
    const result = await query(
      `INSERT INTO rate_limits (scope, subject, window_start, count) VALUES ($1, $2, $3, 1)
       ON CONFLICT (scope, subject, window_start) DO UPDATE SET count = rate_limits.count + 1
       RETURNING count`,
      [scope, subject, windowStart]
    );
    const count = Number(result.rows[0].count);
    const windowEnd = new Date(new Date(windowStart).getTime() + windowMs).getTime();
    return { allowed: count <= limit, retryAfter: Math.max(1, Math.ceil((windowEnd - now) / 1000)) };
  });
}

module.exports = { consumeRateLimit };
