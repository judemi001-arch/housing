# Implementation handoff

## Current status

- The rebuild is implemented on `arena/649bc793-housing`.
- The old recovery-code/email-recovery routes and UI have been removed.
- Local automated tests cover the public site, full sectioned admin content editor, custom pages, client account flow, and database-backed image upload/proxy flow; real-browser probes cover the public site, admin editor, custom pages, and client account flow.
- Hosted production behavior is not verified by this source change. Vercel Deployment Protection was left unchanged; a protected hosted URL can still show a Vercel login page.

## Architecture

- `index.html`, `styles.css`, `admin-schema.js`, and `app.js` are a dependency-free browser application. Hash routes keep navigation working on static hosting. `admin-schema.js` defines the labeled section and repeatable-collection editor; custom pages and edited routes are rendered by the public router.
- `site-defaults.json` remains the existing Midloch content source. The browser loads `/api/config` first and falls back to this file when the API is unavailable. `placeholder-defaults.json` is a separate unapproved draft and is not loaded automatically.
- `assets/` contains the local Midloch hero, property, brand, and icon assets. New uploads use database storage and randomized keys, not repository files.
- `api/index.js` is the single Vercel serverless function. It dispatches to the route modules in `handlers/`; `vercel.json` rewrites `/api/(.*)` to that function with the original path. This keeps the deployment within the Hobby plan's 12-function limit.
- `api/_lib/` contains shared database, authentication, configuration, security, HTTP, media-key, and database media-storage helpers. `server.js` uses the same dispatcher locally and serves public static files and assets.
- `api/_lib/database.js` supports PostgreSQL in production and SQLite for local development and tests. Both adapters use parameterized queries and transactional workflows where required. The `media_objects` table stores uploaded image bytes.
- Runtime npm dependency is `pg`. There is no front-end build step.

## Database

The schema creates these tables on first use:

- `site_config`: one saved JSON configuration document
- `media_objects`: randomized uploaded image keys, content types, binary data, and sizes
- `inquiries`: server-side contact messages and inbox status
- `admin_account`: the administrator password hash
- `admin_setup_tokens`: temporary single-use setup credentials
- `admin_sessions`: hashed admin session tokens, CSRF tokens, and expiration times
- `user_accounts`: registered client profiles and password hashes
- `user_sessions`: hashed client session tokens and expiration times
- `investments`: client investment requests and review status
- `rate_limits`: fixed-window counters keyed by scope, subject, and window
- `idempotency_keys`: original inquiry responses and request hashes for safe retries

PostgreSQL is selected with `POSTGRES_URL` or `DATABASE_URL`. Local development uses `SQLITE_PATH`, defaulting to `.data/housing.sqlite`. Production does not silently fall back to an ephemeral SQLite file.

## Public and admin API

- `GET /api/config` returns public configuration, falling back to Midloch defaults if storage is unavailable.
- `POST /api/inquiries` validates and stores an inquiry. It requires an `Idempotency-Key` header.
- `GET /api/health` reports whether a database adapter is configured and initializes the schema.
- `GET /api/admin/setup-status` and `POST /api/admin/setup` provide the one-time password setup flow. A private link uses `?admin-setup=<token>#/admin/setup` (the legacy `#/admin/setup/<token>` form also works) and lets the owner choose a new password without the old one. The token is invalidated after successful use and existing admin sessions are revoked; environment-provided tokens retain only a used hash marker so a restart cannot reactivate them.
- `POST /api/admin/login` verifies the admin password and creates an HTTP-only session cookie.
- `GET /api/admin/session` reports the current admin session and returns its CSRF token when signed in.
- `POST /api/admin/logout` removes the admin session.
- `GET /api/admin/config` reads saved settings; `PUT` validates and saves them.
- `POST /api/admin/media` accepts an authenticated image upload up to 3 MB, stores it in `media_objects`, and returns a media URL.
- `GET /api/media?key=...` serves a validated uploaded image from database storage.
- `GET /api/admin/inquiries` reads the inbox. `PATCH` changes inquiry status. `DELETE` removes an inquiry.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/session` manage client accounts.
- `GET|PATCH /api/profile` reads or updates the authenticated profile.
- `GET /api/dashboard` returns the authenticated profile and investment requests.
- `POST /api/investments` creates an authenticated investment request for a configured offering.

Admin mutations require the session cookie, `X-CSRF-Token`, and a matching request origin when an Origin header is present. Session tokens are hashed before storage. Cookies use `HttpOnly`, same-site attributes, and `Secure` in production when appropriate. Trusted server-to-server clients can instead use `ADMIN_API_TOKEN_HASH` with a bearer token; only the token hash is stored, and no token is exposed to browser code.

Image storage uses the configured site database through the `media_objects` table; no external bucket or S3 credentials are required. Uploads are limited to JPEG, PNG, WebP, and GIF up to 3 MB, with signature checks and randomized `uploads/` keys. The JSON request limit stays below Vercel's default 4.5 MB function body cap. See `README.md` for configuration and secure server-only ChatGPT API integration instructions; no direct ChatGPT connector is included.

## Security behavior

- Inquiry, registration, profile, and investment fields have server-side type and length checks.
- Passwords use scrypt hashes; plaintext passwords and session tokens are not stored.
- The honeypot, minimum submission time, URL/keyword scoring, repeated-content checks, and rate limits reduce automated submissions.
- Default inquiry limits are 8 per IP per hour and 3 per email per hour. They can be adjusted with `RATE_LIMIT_INQUIRY_IP` and `RATE_LIMIT_INQUIRY_EMAIL`.
- Admin login defaults to 5 attempts per IP per 15 minutes; client login defaults to 10 attempts per email per 15 minutes.
- Idempotency records expire after 24 hours. A repeated key with the same validated content returns the original response; a different payload returns HTTP 409.
- Public output escapes text and attributes. Image, external-link, color, and map URL allowlists prevent active-content URLs.
- The old recovery endpoints are not registered in `server.js` and their implementation files have been removed.

## Content rules

The Midloch reference content, property images, offerings, and legal text are configurable through `site-defaults.json` and the admin configuration API. The active defaults include clearly marked placeholder copy for the audited non-home pages; edit it in the admin and review it before publication. Review business claims, legal language, and offering terms before using them for a live client publication. Offering figures are labeled as illustrative and are not forecasts or guarantees.

The authenticated admin content form supports the full sectioned CMS: brand/theme/SEO, home, offerings, properties, about/team/partners, contact, resources/FAQ, pages/legal/navigation, and client-portal text. Repeatable collections support add/remove operations, and every input has a label and description. The configuration API preserves safe nested fields, custom pages, string arrays, and uploaded media URLs while validating routes and unsafe URLs.

`placeholder-defaults.json` contains separate placeholder Midloch draft content. It does not replace `site-defaults.json` or saved production content. Promote or import it only after explicit approval and review.

## Verification

Run `npm test` for the automated suite. The current 23 tests cover Midloch defaults, the labeled CMS schema, placeholder admin fields, saved-config migration and empty states, configuration sanitization and route validation, password hashing, inquiry storage/idempotency, rate limits, single-use admin setup, admin content updates, bearer authentication, media validation, database-backed upload/proxy behavior, registration, sessions, profiles, investments, dashboards, and logout.

Real-browser probes passed:

- public routes at 320, 375, 768, and 1440 pixels without horizontal overflow;
- mobile navigation and no preloader element;
- registration, investment submission, profile editing, logout, and same-hash login;
- first-run admin password setup, setup replay rejection, admin login, full sectioned content editing, custom-page creation/navigation, live content updates, and restored-session logout;
- desktop and mobile admin layout at 375 pixels without horizontal overflow or browser errors.

The automated integration suite also covers authenticated database image upload, the 3 MiB binary round-trip, saved media URLs, and public media proxy loading.

On a deployed preview, additionally verify:

- `/api/health` reports the intended PostgreSQL adapter;
- persistent PostgreSQL storage works for inquiries, users, sessions, investments, and `media_objects`;
- authenticated image upload and public media retrieval use the database-backed flow;
- admin setup/login, CSRF rejection, content save, inbox access, and logout;
- public hero/property images and all hash routes at phone widths;
- contact submission and duplicate retry against persistent storage.

Do not promote to production or claim hosted verification until those checks pass and the user requests promotion. Vercel Deployment Protection should remain unchanged unless the user explicitly asks for a different setting.
