# Midloch real estate website

A responsive Midloch-style real estate website with a server-backed client portal and administration area. The site includes the Chicago skyline hero, property cards, investment offerings, company content, contact/inquiry storage, registration, login, profiles, and an authenticated investment dashboard.

## Local development

```sh
npm install
npm run dev
```

Open `http://localhost:8000`. The server listens on `0.0.0.0` and uses SQLite at `.data/housing.sqlite` by default. Set `SQLITE_PATH` to use another local database file or `:memory:` for tests.

Public hash routes include:

- `#/` — home
- `#/offerings`, `#/portfolio`, `#/about`, `#/contact`
- `#/investors`, `#/faq`, `#/privacy`, `#/terms`, `#/disclosure`
- `#/register`, `#/login`, `#/dashboard`, `#/profile`
- `#/admin` — one-time password setup and administration

## First-run administrator setup

The admin area uses a single page for initial password setup. If no administrator password is configured, open `#/admin`, choose a password of at least 12 characters, and confirm it. A successful setup:

- stores only a scrypt password hash;
- deletes the setup credential/token;
- revokes existing admin sessions; and
- returns the page to normal admin login.

A replay of the setup request is rejected. If `ADMIN_PASSWORD_HASH` is already configured, use the normal admin login instead. There is no recovery-code or email-recovery flow.

After signing in, **Site content** provides fields for the brand name, hero title, hero text, and hero image. Local `assets/` paths and secure HTTPS image URLs are supported. Saved content is returned by `/api/config`, so hero and brand edits appear when the public site is reloaded.

## Client portal

Visitors can create an account with a name, email, and password. Authenticated users can:

- view and update their profile;
- open a dashboard with account activity and investment requests;
- submit an investment request for a configured offering; and
- log out and sign back in.

Passwords are hashed, session tokens are stored as hashes in HTTP-only cookies, and private dashboard API routes require an authenticated session. Investment submissions are requests for review, not payments or guaranteed investments.

## Database configuration

PostgreSQL is selected with `POSTGRES_URL` or `DATABASE_URL`. Local development and tests use SQLite through `SQLITE_PATH`. Production does not silently fall back to an ephemeral SQLite database.

The schema includes saved site configuration, inquiries, admin setup/account sessions, user accounts and sessions, investment requests, rate limits, and idempotency records. Table initialization happens on first database use.

## Inquiry and security protections

The contact form sends JSON to `/api/inquiries`; it does not store inquiries only in the browser. The server provides required-field and length validation, honeypot/timing checks, spam scoring, database-backed rate limits, idempotency keys, parameterized queries, escaped public rendering, origin checks, and CSRF protection for admin mutations.

External links and image URLs are restricted to safe schemes. Local Midloch assets are served from `assets/`. Admin and user session cookies are HTTP-only and use `Secure` in production when appropriate.

## Tests

```sh
npm test
```

The automated suite uses the local SQLite adapter and covers Midloch defaults, configuration sanitization, password hashing, inquiry storage/idempotency, rate limits, single-use admin setup, admin content updates, registration, sessions, profiles, investments, dashboards, and logout.

Separate real-browser checks cover desktop and mobile rendering at 320, 375, 768, and 1440 pixels, mobile navigation, the complete account flow, admin setup/content editing, and the absence of horizontal overflow or browser errors.

See `HANDOFF.md` for architecture and deployment verification notes.
