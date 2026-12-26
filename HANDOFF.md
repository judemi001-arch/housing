# Housing site handoff

## What is in the repo

- `index.html` is the complete site: plain HTML, CSS, and JavaScript in one file, with no build step, framework, package dependency, external font, CDN, or remote image by default.
- The single `CONFIG` object at the top of the script drives branding, theme tokens, SEO, section order/visibility, offerings, properties, team, testimonials, FAQ, partners, contact content, and disclosure.
- The `sections` array controls rendering order and visibility. Each entry has `id`, `label`, `visible`, and `nav`.
- Empty hero/property image slots render inline artwork. Filling a slot renders an `img` element. Four compressed AI-generated placeholder visuals are embedded in `CONFIG` as data URLs and are visibly labelled as illustrative; they are not approved property photography.
- The visual refresh uses a wider editorial layout, refined navigation, richer cards, stronger dashboard styling, and a dedicated admin sidebar. Inner pages avoid repeating the page and section headings.
- The site includes hash-routed pages for Home, Offerings, Properties, Dashboard, About, Investors, FAQ, Contact, and Disclosure. The primary navigation uses six distinct routes; footer links include the remaining pages.
- The calculator has editable start/end date-time controls, synchronized hold time, illustrative profit output, and inline SVG charts. The home page and Offerings page also include a hypothetical plan-range chart. No chart library or CDN is used.
- The site includes the FAQ accordion, local-browser lead form, runtime SEO, sticky navigation, mobile menu, reduced-motion handling, and the `#admin` previewer.

## Preview and deployment reality

- Current Arena branch: `arena/649bc793-housing` (branched from `5d3d4b2229ffd6706c987b0ba8822e1fd2c11cd0`).
- The local preview server is bound to `0.0.0.0` on port `8000`.
- Vercel project `housing` already exists. Git pushes to the current Arena branch trigger Vercel's own deployment; no project or domain was created or changed.
- The first verified branch deployment was `READY` at `https://housing-gmoa7givl-judemi001-arch.vercel.app`. Later pushes receive new Vercel deployment URLs; check the latest deployment in the existing project.
- This Arena session is restricted to its current branch. It did not push `main`, so the production deployment remains pending a main-branch merge outside this session. The production branch setting is still `main` with auto-deploy enabled.
- Team Deployment Protection may require a Vercel login. The connector cannot change it. Once, in the Vercel dashboard: `housing` → `Settings` → `Protection & Optimization` → `Deployment Protection` → set `Production` to `Off`.

## Per-browser previewer

Open `#admin` on the site.

- Default preview password: `preview`. The SHA-256 hash is in `CONFIG.admin.passwordHash`; replace it before launch.
- Unlock is session-scoped through `sessionStorage`.
- Brand and theme edits have a live preview. Save writes a CONFIG override to localStorage key `housing_config_override`, applied at boot.
- The Site content tab edits the hero, approach, section introductions, contact text, dashboard labels, footer, and shared labels. The Plans & end dates collection edits each plan's start and end date-time and connects them to the dashboard.
- Header, hero, property, value, approach, investor, team, and other image fields accept an image URL or an uploaded image up to 1 MB. Embedded data images have a friendly replacement field instead of displaying base64 in the editor. Uploads are read in the browser as data URLs and remain part of the local CONFIG override.
- Collections support add, edit, delete, and reorder, including review steps and page navigation. The Sections tab reorders or hides home sections; Pages & navigation controls the distinct route links. Investor names, photos, roles, and consented quotes are managed in the Investors & quotes collection.
- The Leads tab reads localStorage key `housing_leads` and exports CSV.
- CONFIG data supports JSON export/import, reset to defaults, and **Copy patched CONFIG** for handing edited data back for a source hardening pass.
- This is a per-browser previewer, not a CMS. Edits and inquiry leads stay in that browser; no lead is transmitted to a server.

## Placeholder content

All unapproved brand details, performance figures, offering terms, property examples, team profiles, partner marks, and testimonials remain visibly labelled as illustrative placeholders. The header also carries a CONFIG-driven placeholder label. Replace them only with client-approved, audited, and consented content.

Midloch is used as a layout reference for the header/logo, hero image, track-record, value-card, property, and approach placements. No Midloch branding or photography is bundled. The dashboard uses an Apexchain-style amount/plan/date/profit layout as a reference only; it does not copy Apexchain returns or imply an offer, affiliation, or endorsement.

The four-paragraph risk disclosure and hypothetical-calculator warning are intentional compliance content. The AI-generated visuals are placeholders only, not approved photography or endorsements. Approved brand assets, audited figures and offering names, property photography, and licensed testimonials are still outstanding; the current artwork and named content are placeholders.

## Verification completed

- All 13 home sections mount in CONFIG order; 4 offering cards, 6 properties, 8 features, 3 testimonials, 4 team placeholders, 6 FAQ items, and 6 partner placeholders render.
- All nine page records render through their hash routes. The six primary navigation routes are distinct, and the Offerings inner page includes the plan-range SVG chart.
- Calculator default: `$100,000` at `8–10%` for `5` years produces `$146,933 – $161,051`; the year-by-year table and home/dashboard charts update with the selected plan and hold period.
- FAQ toggles and the mobile hamburger work.
- Inquiry submission persists to `housing_leads`, shows confirmation, and appears in the previewer leads table.
- Admin unlock, live brand/theme edits, site-content edits, embedded-image replacement and upload/save, plan-end date editing, section reorder, collection add/delete/reorder, disclosure editing, CSV export, JSON export/import, and reset were exercised.
- Real-browser checks passed at widths `320`, `375`, `600`, `850`, `1024`, and `1440` pixels with no horizontal overflow.
- Accessibility label/duplicate-ID audit, reduced-motion check, boot-time CONFIG override, and CSV/JSON round trips passed.
- Browser console and page-error counts were zero; no remote asset requests were made.
