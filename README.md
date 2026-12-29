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

After signing in, **Content manager** provides a sectioned editor for:

- Brand, search metadata, theme colors, and shared images;
- Home, investment offerings, properties/portfolio, about, team, partners, contact, investor resources, FAQ, legal pages, navigation, custom pages, and client-portal text;
- Repeatable collections with add/remove controls for properties, offerings, cards, team profiles, partners, comments, FAQs, locations, social links, and pages.

Every input has a visible label and a description of what it controls. **Save all changes** validates the whole form, including fields on hidden sections, and saves the complete configuration. Custom page routes are validated for uniqueness and reserved account/admin routes. Uploaded images use external S3-compatible storage; they are not written into Git or the repository.

### Placeholder content

`placeholder-defaults.json` is a separate, clearly marked draft of new Midloch placeholder content. It is **not** loaded automatically and does not modify `site-defaults.json` or saved database content. After explicit approval, it can be reviewed and intentionally promoted to the default content source or imported through the admin. Do not treat its sample properties, figures, contact details, or legal text as approved production copy.

## External image storage

Image uploads accept JPEG, PNG, WebP, and GIF files up to 3 MB. The server checks image signatures, generates randomized `uploads/` keys, and stores objects in the configured S3-compatible bucket. Public images are served through `GET /api/media?key=...`; the bucket does not need to be publicly exposed. Existing saved inline images are served through `/api/legacy-image?hash=...` so the public configuration stays small; new uploads still use external storage. Public configuration responses support ETag revalidation.

Configure the storage environment on the server:

- `S3_BUCKET` (or `AWS_S3_BUCKET` / `STORAGE_BUCKET`)
- `AWS_REGION`
- `AWS_ENDPOINT_URL_S3` for a custom S3-compatible endpoint
- `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` for local or explicitly configured credentials

For AWS production, prefer an IAM role or the AWS SDK default credential provider chain instead of committing credentials. Keep uploaded files out of Git. Uploads require an authenticated admin session and CSRF token in the browser; server-to-server clients can use the optional bearer-token flow below.

### Server-to-server admin API

`ADMIN_API_TOKEN_HASH` enables an optional `Authorization: Bearer <random-token>` flow for trusted server-to-server clients. Store only the SHA-256 hash of a randomly generated token in the server environment. Do not put the token in browser code, public configuration, chat, or Git. Browser session authentication and CSRF protection remain the normal admin flow. If a non-browser client sends an `Origin` header, allow that origin through `ALLOWED_ORIGINS`.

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

## Secure ChatGPT API integration instructions

There is **no direct ChatGPT connector** in this project. The CMS does not send content to ChatGPT or expose an API credential to the browser.

If you later add a ChatGPT integration, use a server-only integration and keep the credential out of chat and source control:

1. Create an API key in your OpenAI account and store it in a secret manager or the hosting provider's environment-variable settings. A suitable variable name is `OPENAI_API_KEY`; do not paste the key into this repository or conversation.
2. Add the integration only to server-side code. Call the Chat Completions API over HTTPS from the server, using the model and account settings you choose. Never put the key in `app.js`, `admin-schema.js`, public `/api/config`, client-side bundles, or uploaded content.
3. Add server-side input validation, request timeouts, token limits, rate limiting, audit logging, and a way to revoke the key. Do not send private inquiries, account details, or other sensitive data without an explicit data-handling review.
4. Test the integration locally and on an approved preview before changing production credentials or promoting a deployment. Preserve the existing public site, admin, and client-account flows, and leave Vercel Deployment Protection enabled and unchanged unless you explicitly request otherwise.

No ChatGPT API route or credential is configured by this CMS change.

## Tests

```sh
npm test
```

The automated suite uses the local SQLite adapter and covers Midloch defaults, the labeled CMS schema, configuration sanitization and route validation, password hashing, inquiry storage/idempotency, rate limits, single-use admin setup, admin content updates, bearer authentication, S3-compatible image upload/proxy behavior, registration, sessions, profiles, investments, dashboards, and logout.

Separate real-browser checks cover desktop and mobile rendering at 320, 375, 768, and 1440 pixels, mobile navigation, the complete account flow, admin setup/content editing, and the absence of horizontal overflow or browser errors.

See `HANDOFF.md` for architecture and deployment verification notes.
