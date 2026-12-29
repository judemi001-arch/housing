# Configurable Midloch site handoff

## Architecture

- `index.html` is the complete app shell: responsive CSS, a single `DEFAULT_CONFIG` object, hash router, public page renderers, and the admin editor. There is no build step, framework, package dependency, external font, CDN, or remote image dependency by default.
- Public templates do not hardcode the brand name, theme colors, page copy, legal content, property fields, or image sources. Initial reference content lives in `DEFAULT_CONFIG`; admin changes are merged over it and persisted in the browser.
- `assets/` contains the initial local reference images. Every image path is configurable. The Images admin tab accepts replacement URLs or uploads up to 1 MB; uploads become data URLs in the browser’s configuration override.
- The visual system retains the Midloch navy/gold/blue treatment, Chicago hero, track-record cards, value cards, property cards, approach panel, and footer. Colors are applied through CSS variables from `CONFIG.theme`.

## Public routes

- `#/` — Home
- `#/portfolio` — Portfolio listing
- `#/portfolio/:property-id` — Property detail pages
- `#/about` — About
- `#/contact` — Contact details and inquiry form
- `#/privacy` — Privacy Policy
- `#/terms` — Terms of Use
- `#/disclosure` — Disclaimer
- `#admin` — Admin previewer (also supports `#/admin`)

The previous calculator, dashboard, offering plans, investor/testimonial content, team/partner sections, FAQ, and old localStorage configuration schema have been removed.

## Admin previewer

Open `#admin`; the default preview password is `preview`.

- **Brand & theme:** full name, header name, tagline, Client Portal link/label, SEO text, brand mark, and all theme color fields.
- **Home content:** hero, introduction, statistics, value cards, property-section labels, approach text, and collection add/edit/delete/reorder controls.
- **Pages & legal:** page labels/routes/visibility/navigation/footer settings, About paragraphs, contact details/form labels, Privacy Policy, Terms of Use, Disclaimer, copyright, footer disclaimer, and not-found content.
- **Properties:** add/edit/delete/reorder properties and edit their detail-page fields and images.
- **Images:** URL or upload controls for the brand mark, hero, icons, and every property image. Friendly URL fields do not display base64 data.
- **Leads:** contact-form submissions are stored locally in this browser; CSV export and clearing are available.
- **Data:** complete JSON export/import and reset to reference defaults.

Storage keys are `midloch_config_override` for configuration and `midloch_leads` for inquiries. This is a per-browser previewer, not a server-side CMS; exported JSON can be used for a server-side publishing workflow.

## Preview and deployment reality

- Current Arena branch: `arena/649bc793-housing` (branched from `5d3d4b2229ffd6706c987b0ba8822e1fd2c11cd0`).
- The local preview server is bound to `0.0.0.0` on port `8000` and serves the current app and `assets/` directory.
- PR #2 from the earlier static Midloch revision was merged into `main`; remote `main` was at merge commit `95c0a6f78b4bf655f83456c5ea8a73a8caeccd57` before this configurable revision began.
- The configurable revision is local work on the current Arena branch. It has not been pushed or deployed by this handoff. Publishing requires the session's branch/PR workflow; this session cannot directly push `main`.
- Vercel project `housing` already exists. Git pushes to the current Arena branch trigger Vercel deployments; check the latest deployment in the existing project. Deployment Protection may require a Vercel login.

## Verification completed

- `/tmp/housing-dynamic-probe.js` passed all eight public route checks and the admin workflow for brand/name, theme color, Privacy Policy, Terms of Use, image upload, and contact leads.
- `/tmp/housing-dynamic-extra-probe.js` passed property add/detail/delete, URL image replacement, JSON import, and reset-to-defaults checks.
- Browser checks passed at widths `320`, `375`, `600`, `850`, `1024`, and `1440` pixels with no horizontal overflow.
- `/tmp/housing-dynamic-responsive-probe.js` passed every public route at `320`, `375`, `768`, and `1440` pixels, plus the mobile admin layout.
- Mobile navigation, property detail routes, contact confirmation, admin persistence, and image upload behavior were exercised.
- The smoke test loaded all local images with zero console errors, zero failed requests, and zero remote asset requests.
- Settled screenshots were inspected for the home page, Portfolio, Contact, and admin interface.

## Content note

The visible branding, copy, statistics, property names, and links are based on the user-requested Midloch reference. This is a reference replica, not a statement of affiliation or endorsement. Confirm appropriate branding and asset permissions before publication by another party.
