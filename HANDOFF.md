# Housing site handoff

## What is in the repo

- `index.html` is the complete site: plain HTML, CSS, and JavaScript in one file, with no build step, framework, package dependency, external font, CDN, or remote image by default.
- The single `CONFIG` object at the top of the script drives branding, theme tokens, SEO, section order/visibility, offerings, properties, team, testimonials, FAQ, partners, contact content, and disclosure.
- The `sections` array controls rendering order and visibility. Each entry has `id`, `label`, `visible`, and `nav`.
- Empty hero/property image slots render CSS art. Filling a slot renders an `img` element.
- The site includes the calculator, FAQ accordion, local-browser lead form, runtime SEO, sticky navigation, mobile menu, reduced-motion handling, and the `#admin` previewer.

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
- Collections support add, edit, delete, and reorder. The Sections tab reorders or hides sections and controls navigation.
- The Leads tab reads localStorage key `housing_leads` and exports CSV.
- CONFIG data supports JSON export/import, reset to defaults, and **Copy patched CONFIG** for handing edited data back for a source hardening pass.
- This is a per-browser previewer, not a CMS. Edits and inquiry leads stay in that browser; no lead is transmitted to a server.

## Placeholder content

All unapproved brand details, performance figures, offering terms, property examples, team profiles, partner marks, and testimonials remain visibly labelled as illustrative placeholders. Replace them only with client-approved, audited, and consented content. The four-paragraph risk disclosure and hypothetical-calculator warning are intentional compliance content.

## Verification completed

- All 13 sections mount in CONFIG order; 4 offering cards, 6 properties, 8 features, 3 testimonials, 4 team placeholders, 6 FAQ items, and 6 partner placeholders render.
- Calculator default: `$100,000` at `8–10%` for `5` years produces `$146,933 – $161,051`; the year-by-year table updates with the selected vehicle and hold period.
- FAQ toggles and the mobile hamburger work.
- Inquiry submission persists to `housing_leads`, shows confirmation, and appears in the previewer leads table.
- Admin unlock, live brand/theme edits, section reorder, collection add/delete/reorder, disclosure editing, CSV export, JSON export/import, and reset were exercised.
- Real-browser checks passed at widths `320`, `375`, `600`, `850`, `1024`, and `1440` pixels with no horizontal overflow.
- Accessibility label/duplicate-ID audit, reduced-motion check, boot-time CONFIG override, and CSV/JSON round trips passed.
- Browser console and page-error counts were zero; no remote asset requests were made.
