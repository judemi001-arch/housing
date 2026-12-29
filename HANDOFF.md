# Implementation handoff

## Architecture

- `index.html`, `styles.css`, and `app.js` are a dependency-free browser application. Hash routes keep navigation working on static hosting.
- `site-defaults.json` is the neutral starting configuration. It contains no sample listings, statistics, business claims, or third-party branding.
- `api/` contains Vercel-compatible Node request handlers. `server.js` exposes the same handlers locally and serves only the public static files.
- `api/_lib/database.js` supports PostgreSQL in production and SQLite for local development and tests. Both adapters use the same schema and transactional inquiry workflow.
- `pg` is the only runtime npm dependency. There is no front-end build step.

## Database

The schema creates these tables on first use:

- `site_config`: one saved JSON configuration document
- `inquiries`: server-side contact messages and inbox status
- `admin_sessions`: hashed session tokens, CSRF tokens, and expiration times
- `rate_limits`: fixed-window counters keyed by scope, subject, and window
- `idempotency_keys`: original response bodies and request hashes for safe retries

PostgreSQL is selected with `POSTGRES_URL` or `DATABASE_URL`. Local development uses `SQLITE_PATH`, defaulting to `.data/housing.sqlite`. Production does not silently fall back to an ephemeral SQLite file.

## Public and admin API

- `GET /api/config` returns the public configuration, falling back to neutral defaults if storage is unavailable.
- `POST /api/inquiries` validates and stores an inquiry. It requires an `Idempotency-Key` header.
- `GET /api/health` reports whether a database adapter is configured without exposing connection details.
- `POST /api/admin/login` verifies the configured password hash and creates an HTTP-only session cookie.
- `GET /api/admin/session` reports the current session and returns its CSRF token when signed in.
- `POST /api/admin/logout` removes the session.
- `GET /api/admin/config` reads saved settings; `PUT` validates and saves them.
- `GET /api/admin/inquiries` reads the inbox. `PATCH` changes `new`, `read`, or `archived` status. `DELETE` removes an inquiry.

Admin mutations require the session cookie, `X-CSRF-Token`, and a matching request origin when an Origin header is present. Session tokens are hashed before storage. Cookies use `HttpOnly`, `SameSite=Strict`, and `Secure` in production.

## Security behavior

- Inquiry fields have server-side type and length checks; email addresses are normalized.
- The honeypot, minimum submission time, URL/keyword scoring, and repeated-content checks reduce automated submissions.
- Default inquiry limits are 8 per IP per hour and 3 per email per hour. They can be adjusted with `RATE_LIMIT_INQUIRY_IP` and `RATE_LIMIT_INQUIRY_EMAIL`.
- Login defaults to 5 attempts per IP per 15 minutes.
- Idempotency records expire after 24 hours. A repeated key with the same validated content returns the original response; a different payload returns HTTP 409.
- Public output escapes text and attributes. Image, external-link, color, and map URL allowlists prevent active-content URLs.
- Uploaded images are limited to PNG, JPEG, WebP, and GIF. SVG uploads are not accepted.

## Content rules

The administrator must supply the business name, contact information, properties, statistics, legal text, social icons, and map location. The initial empty state is deliberate; do not add invented statistics or listings to make the site look complete.

For the map, open Google Maps, choose Share, then Embed a map, and paste the resulting HTTPS embed URL into **Contact & map → Google Maps embed URL**. No country is hard-coded.

For footer social icons, add each link under **Contact & map → Footer social icons** and upload its original icon. The footer has no administration link.

## Verification checklist

Run `npm test` and the browser probe against a local server. Check:

- All public routes and property detail routes
- Empty default content and no unexpected remote assets
- Mobile widths down to 320px without horizontal overflow
- Contact submission, duplicate retry, rate limiting, and spam rejection
- Admin login, CSRF rejection, configuration save, inbox read, status update, and logout
- Google Maps embed and original social icon rendering after admin save

## Completed local verification

- `npm test`: 10 tests passing, including HTTP API, database idempotency, rate limits, password verification, and CSRF checks.
- Browser probes passed for public routes, mobile overflow, contact submission, admin login, property/statistic editing, original social icons, and Google Maps rendering.
- The working tree contains no copied branding or image assets. Production has not been updated for this revision; Vercel Postgres and the administrator password hash are still required before deployment.

## Deployment checklist

1. Enable Vercel Postgres for the project and confirm `POSTGRES_URL` is present.
2. Generate and configure `ADMIN_PASSWORD_HASH`; configure a separate `RATE_LIMIT_SECRET`.
3. Deploy the current branch and verify `/api/health` reports `postgres`.
4. Test a real inquiry and confirm it appears in `#admin → Inquiries`.
5. Add the approved business content and original assets through the admin area.
6. Confirm the production footer contains no administration link and the old reference content is absent.
