# Configurable Midloch reference site

A responsive, routed single-page app with a client-side admin for branding, colors, content, legal pages, properties, offerings, images, and investor resources.

## Run locally

Serve this directory with any static HTTP server and open `index.html`. No build step or runtime dependencies are required.

- Public site: `#/`
- Admin previewer: `#admin` (default password `preview`)
- Initial images are in `assets/`; replace them through the admin Images tab or the relevant content editor.

## Global settings

Open **Site settings** in the admin to edit the shared site name, legal entity name, contact details, legal content, footer text, SEO text, and theme colors once. Content can use `{{brand.name}}` and `{{brand.legalName}}`; public templates resolve those tokens across every route. The complete configuration JSON is also editable for bulk changes and export/import.

Existing overrides from the earlier schema are migrated without discarding custom content. Mobile form controls use a 16px minimum font size to prevent iOS focus zoom without disabling pinch zoom.

See `HANDOFF.md` for all routes, configuration keys, admin capabilities, verification, and deployment notes.
