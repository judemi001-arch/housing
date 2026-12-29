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

The hosted backend uses PostgreSQL through Vercel Postgres. Enable the Vercel Postgres integration for the `housing` project in the Vercel dashboard. The integration supplies `POSTGRES_URL`; `DATABASE_URL` is also accepted when `POSTGRES_URL` is absent.

1. Create a strong administrator password and run `npm run hash-password`. Enter the password at the prompt, or set `ADMIN_PASSWORD` only in a local shell for this one command. Do not put the password in chat or commit it.
2. Copy the generated `ADMIN_PASSWORD_HASH` value into the Vercel project environment variables for Production and Preview.
3. Set `RATE_LIMIT_SECRET` to a separate long random value in Vercel.
4. Redeploy after the database and environment variables are configured.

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

Tests use the local SQLite adapter and cover configuration validation, password verification, inquiry storage, idempotency, rate limits, and HTTP security behavior. Browser checks cover public routes, responsive layouts, contact submission, and admin access.

See `HANDOFF.md` for the API and deployment checklist.
