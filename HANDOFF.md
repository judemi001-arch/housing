# Configurable Midloch site handoff

## Architecture

- `index.html` is the complete app shell: responsive CSS, a single `DEFAULT_CONFIG` object, hash router, public page renderers, and the admin editor. There is no build step, framework, package dependency, external font, CDN, or remote image dependency by default.
- Public templates render reference content and image sources from `CONFIG`. Initial reference content lives in `DEFAULT_CONFIG`; admin changes are merged over it and persisted in the browser.
- Shared values use tokens such as `{{brand.name}}` and `{{brand.legalName}}`. The public renderer resolves tokens while the admin keeps the raw token text editable. Legacy saved configurations are migrated to tokens without removing custom content.
- `assets/` contains the initial local reference images. Every image path is configurable. Image editors accept replacement URLs or uploads up to 1 MB; uploads become data URLs in the browser’s configuration override. Missing images use a neutral placeholder rather than hardcoded artwork.
- The visual system retains the Midloch navy/gold/blue treatment, Chicago hero, track-record cards, value cards, property cards, approach panel, and footer. The primary palette is applied through CSS variables from `CONFIG.theme`.
- Mobile text inputs, selects, and textareas use at least 16px font size to avoid iOS focus zoom. The viewport does not disable user pinch zoom.

## Public routes

- `#/` — Home
- `#/offerings` — Configurable investment offerings
- `#/dashboard` — Portfolio overview, charts, and interactive calculator
- `#/portfolio` — Portfolio listing
- `#/portfolio/:property-id` — Property detail pages
- `#/about` — About, team profiles, and partners
- `#/contact` — Contact details and inquiry form
- `#/investors` — Approved investor comments and client portal link
- `#/faq` — Editable frequently asked questions
- `#/privacy` — Privacy Policy
- `#/terms` — Terms of Use
- `#/disclosure` — Disclaimer
- `#admin` — Admin previewer (also supports `#/admin`)

The dashboard calculator supports configurable plans, amount, start/end dates, hold period, lower/upper return scenarios, projected-value charts, annual-profit bars, and a year-by-year table. Its outputs are labelled as hypothetical illustrations, not forecasts.

## Admin previewer

Open `#admin`; the default preview password is `preview`.

- **Site settings:** one global location for site name, legal entity name, tagline, Client Portal link/label, contact details and form labels, office/social collections, SEO text, Privacy Policy, Terms of Use, Disclaimer, copyright, footer disclaimer, theme colors, and the complete master JSON.
- **Home content:** hero, introduction, statistics, value cards, property-section labels, approach text, and collection add/edit/delete/reorder controls.
- **Pages:** page labels/routes/visibility/navigation/footer settings, About content, and not-found content.
- **Properties:** add/edit/delete/reorder properties and edit their detail-page fields and images.
- **Offerings:** offering names, locations, types, return ranges, hold periods, minimums, dates, links, and introductory/disclaimer copy.
- **Dashboard:** dashboard copy, count labels, calculator labels/defaults, charts, table headings, and illustration disclaimers.
- **Investors & FAQ:** investor comments with optional photos and editable FAQ entries.
- **Team & partners:** team profiles with optional photos and partner names, links, and logos.
- **Images:** URL or upload controls for the brand mark, hero, icons, and every property image. Friendly URL fields do not display base64 data.
- **Leads:** contact-form submissions are stored locally in this browser; CSV export and clearing are available.
- **Data:** complete JSON export/import and reset to reference defaults.

Storage keys are `midloch_config_override` for configuration and `midloch_leads` for inquiries. This is a per-browser client-side previewer, not a server-side CMS; exported JSON can be used for a server-side publishing workflow.

## Preview and deployment reality

- Current Arena branch: `arena/649bc793-housing` (branched from `5d3d4b2229ffd6706c987b0ba8822e1fd2c11cd0`).
- The local preview server is bound to `0.0.0.0` on port `8000` and serves the current app and `assets/` directory.
- Earlier static and configurable PRs #1–#3 were merged into `main`; PR #3 merged at `67c710fa0828e10259d80186e461f99b138a04b8`.
- PR #4 (`Add global settings and full client dashboard`) was merged into `main` at `6f70a4503ff87bb991e3793a68c3a98bf6f8ec41`.
- Vercel production deployment `dpl_2VCSbPJswY7juuEdvBVUgiZboWPy` is READY/PROMOTED for that merge commit. Public alias: `https://housing-judemi001-arch.vercel.app`; deployment URL: `https://housing-bccv4k0bz-judemi001-arch.vercel.app`.
- Vercel project `housing` already exists. Deployment Protection may require a Vercel login.

## Verification completed

- `/tmp/housing-revision-probe.js` passed all 11 configured pages plus property detail routes, global name/legal/theme propagation, calculator controls and charts, FAQ interaction, contact leads, admin sections, responsive layouts, and 16px mobile inputs.
- `/tmp/housing-migration-probe.js` passed legacy configuration migration, custom-content preservation, and subsequent global propagation.
- `/tmp/housing-admin-full-probe.js` passed bulk JSON saves, legal editing, offering CRUD, investor images, team/partner collections, and image upload.
- `/tmp/housing-heading-probe.js` passed dedicated heading propagation, and `/tmp/housing-meta-check.js` passed route titles and meta descriptions.
- Browser checks passed at widths `320`, `375`, `600`, `850`, `1024`, and `1440` pixels with no horizontal overflow.
- The probes reported zero browser console errors and zero remote asset requests.
- Settled screenshots were inspected for the home page, dashboard, and admin interface.

## Content note

The visible branding, copy, statistics, property names, and links are based on the user-requested Midloch reference. This is a reference replica, not a statement of affiliation or endorsement. Offering calculations and newly added resource content are illustrative until approved. Confirm appropriate branding, legal review, consent, and asset permissions before publication by another party.
