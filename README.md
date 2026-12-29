# Property website

A responsive property website with original, neutral page structure and a server-backed administration area. The initial configuration contains no sample properties, statistics, contact details, social links, map location, or legal claims. Add your own content in the administration area.

## Local development

```sh
npm install
npm run dev
```

Open `http://localhost:8000`. The local server listens on `0.0.0.0` and uses SQLite at `.data/housing.sqlite` by default. Set `SQLITE_PATH` to use another local database file or `:memory:` for tests.

- Public routes: `#/`, `#/properties`, `#/about`, `#/contact`, `#/privacy`, and `#/terms`
- Administration: `#admin` (there is no administration link in the footer)
- API: `/api/config`, `/api/inquiries`, and `/api/admin/*`

## Production database and administration setup

The hosted backend uses PostgreSQL through a current provider such as Neon in the Vercel Marketplace. Vercel Postgres is not available for new projects. The integration can supply `POSTGRES_URL`; `DATABASE_URL` is also accepted when `POSTGRES_URL` is absent.

The hosted setup can be completed in the Vercel dashboard on a phone; npm and a terminal are not required.

1. Connect Neon from **Marketplace** and confirm the database variables are available to Preview and Production.
2. Configure `ADMIN_PASSWORD_HASH`, `ADMIN_RECOVERY_CODE_HASH`, `ADMIN_EMAIL`, and a separate `RATE_LIMIT_SECRET` in **Project → Settings → Environment Variables**. Use privately generated credentials; do not put passwords or recovery codes in chat or commit them.
3. Deploy a preview and open `/api/health`. A response with `database: "postgres"` confirms the hosted connection and schema initialization.
4. Open `#admin` to sign in. The sign-in page also offers a one-time recovery code. After that code is used, use the new password; a replay of the code is rejected.

For optional email recovery later, connect an email provider and configure `RESEND_API_KEY`, `EMAIL_FROM`, and the public `PUBLIC_SITE_URL` in Vercel. The implementation uses Resend when those values are present. Email links are single-use and expire after 30 minutes. Until email delivery is configured, use the recovery code instead.

The application intentionally does not use a hard-coded administrator password. If the database or password hash is not configured, public neutral content remains available, but inquiries and administration return a temporary-unavailable response rather than pretending to save data.

## Content administration

Sign in at `#admin` to edit:

- Site name, logo, SEO text, footer text, colors, and legal pages
- Home introduction, hero, and administrator-supplied statistics
- Properties and their optional images and listing links
- About content
- Phone, email, locations, inquiry labels, and confirmation text
- Footer social links with the original icon uploaded or supplied by URL
- A Google Maps embed URL for a location in any country

Images uploaded through the admin are limited to PNG, JPEG, WebP, or GIF files up to 512 KB. Map embeds are restricted to Google Maps HTTPS URLs. Social and listing links are restricted to HTTP(S).

## Inquiry protections

The contact form sends JSON to `/api/inquiries`; it does not store inquiries in the browser. The server provides:

- Required-field, length, email, and content validation
- A hidden honeypot and submission-timing check
- Link and keyword spam scoring
- Per-IP and per-email database-backed rate limits
- Idempotency keys so retries do not create duplicate inquiries
- HTTP-only, same-site admin sessions with expiration
- CSRF tokens and origin checks for admin mutations
- Parameterized database queries and escaped public rendering

## Tests

```sh
npm test
```

Tests use the local SQLite adapter and cover configuration validation, password verification, inquiry storage, idempotency, rate limits, HTTP security behavior, and recovery-code/email-token lifecycle behavior. Browser checks cover public routes, responsive layouts, contact submission, admin access, and mobile recovery forms.

See `HANDOFF.md` for the API and deployment checklist.
