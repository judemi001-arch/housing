# Implementation handoff

## Current status

- Branch `arena/649bc793-housing` contains the neutral property site and server-backed administration implementation in PR #6. The pull request is open; production has not been promoted for this revision.
- The recovery implementation includes a one-time recovery code and optional email recovery. Local automated tests and a real-browser mobile recovery probe cover the flow, including replay and concurrent-use protection.
- Hosted Neon connectivity and schema initialization were verified by a one-off preview build that successfully ran `SELECT 1`. Hosted admin recovery and the recovery forms still require verification on a preview accessible past Vercel Deployment Protection. Email delivery is not configured yet.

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
- `admin_account`: the current password hash and recovery contact
- `admin_recovery_tokens`: hashed, expiring email recovery tokens
- `admin_sessions`: hashed session tokens, CSRF tokens, and expiration times
- `rate_limits`: fixed-window counters keyed by scope, subject, and window
- `idempotency_keys`: original response bodies and request hashes for safe retries

PostgreSQL is selected with `POSTGRES_URL` or `DATABASE_URL`. Local development uses `SQLITE_PATH`, defaulting to `.data/housing.sqlite`. Production does not silently fall back to an ephemeral SQLite file.

Use a current Postgres provider such as Neon through the Vercel Marketplace. Vercel Postgres is not available for new projects; do not add that obsolete setup step.

## Public and admin API

- `GET /api/config` returns the public configuration, falling back to neutral defaults if storage is unavailable.
- `POST /api/inquiries` validates and stores an inquiry. It requires an `Idempotency-Key` header.
- `GET /api/health` reports whether a database adapter is configured and initializes the schema. A hosted response with `database: "postgres"` verifies the hosted connection and schema initialization.
- `POST /api/admin/login` verifies the configured password hash and creates an HTTP-only session cookie.
- `GET /api/admin/session` reports the current session and returns its CSRF token when signed in.
- `POST /api/admin/logout` removes the session.
- `POST /api/admin/recover` accepts either the one-time recovery code or an email token and a new password.
- `POST /api/admin/recover-email` requests an email recovery link when email delivery is configured.
- `GET /api/admin/config` reads saved settings; `PUT` validates and saves them.
- `GET /api/admin/inquiries` reads the inbox. `PATCH` changes `new`, `read`, or `archived` status. `DELETE` removes an inquiry.

Admin mutations require the session cookie, `X-CSRF-Token`, and a matching request origin when an Origin header is present. Session tokens are hashed before storage. Cookies use `HttpOnly`, `SameSite=Strict`, and `Secure` in production.

## Recovery behavior

- The initial recovery code is single-use. A successful reset stores the new password hash, revokes existing admin sessions, and prevents the code from being used again.
- Email recovery tokens are stored only as hashes, expire after 30 minutes, and are single-use. A successful token reset also revokes existing sessions.
- Recovery attempts have database-backed IP rate limits. Email recovery also avoids revealing whether an email address is registered.
- Recovery links keep the token in the URL fragment so it is not sent in ordinary page requests. Production links use `PUBLIC_SITE_URL` or Vercel's deployment URL, never an arbitrary request Host header.
- Email recovery requires a provider, `RESEND_API_KEY`, and `EMAIL_FROM`. Set `PUBLIC_SITE_URL` to the public HTTPS site origin when configuring email recovery. Until then, use the one-time recovery code; the application does not claim that email was delivered.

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

## Verification

Run `npm test` for the automated suite. The current local suite covers neutral content, configuration sanitization, password hashing, inquiry storage, idempotency, rate limits, HTTP security, recovery-code replay, concurrent recovery attempts, email-token expiration, session revocation, and safe recovery-link generation. A separate real-browser probe passed the recovery UI at 375px and 320px, including generated-password sign-in, code reset, new-password sign-in, and fragment-token handling.

On a deployed preview, check:

- Hosted Neon connectivity and schema initialization: verified by a one-off preview build that ran `SELECT 1` successfully. The normal `/api/health` browser check remains blocked by Vercel Deployment Protection.
- Public routes and property detail routes work at phone widths down to 320px without horizontal overflow.
- Contact submission, duplicate retry, rate limiting, and spam rejection work with persistent server storage.
- Admin login, CSRF rejection, configuration save, inbox read, status update, and logout work.
- The one-time code resets the password once, a replay is rejected, and old sessions are revoked.
- Google Maps embed and original social icon rendering work after admin save.

## Phone-friendly dashboard checklist

No npm command or terminal is needed for the hosted setup.

1. In Vercel, open the `housing` project and use **Marketplace → Neon** for Postgres. Confirm the database variables are available to Preview and Production. Do not enable Vercel Postgres.
2. In **Project → Settings → Environment Variables**, confirm `ADMIN_PASSWORD_HASH`, `ADMIN_RECOVERY_CODE_HASH`, `ADMIN_EMAIL`, and a separate `RATE_LIMIT_SECRET` are configured for Preview and Production. Use the privately generated credentials; do not put them in chat or commit them.
3. Deploy the current branch as a preview from Vercel. If Vercel Deployment Protection shows a login page, use the dashboard's preview protection setting or an authorized Vercel bypass so the preview can be checked.
4. Open `/api/health` on the preview and confirm it reports `postgres`. Then open `#admin`, sign in with the generated password, and test the recovery-code form if needed.
5. Submit a real inquiry and confirm it appears in **#admin → Inquiries**.
6. Add the approved business content and original assets through the admin area. Confirm the public footer has no administration link and the old reference content is absent.
7. Later, when an email provider is connected, configure `RESEND_API_KEY`, `EMAIL_FROM`, and `PUBLIC_SITE_URL` in Vercel and test **Email a recovery link**. Email recovery is not available before that setup.
8. Promote to Production only after the preview checks pass and the user explicitly requests production promotion. PR #6 must be merged separately if requested.
