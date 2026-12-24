# SEO Evidence Inventory

## Reviewed files

- `src/app/robots.ts`
- `src/app/sitemap.ts`
- `src/app/route.ts`
- `public/website/marketing-index.html`
- `public/website/robots.txt`
- `public/website/site.webmanifest`
- `README.md`
- `package.json`

## Public SEO surface observed

- Primary public page: `/`
- Public policy routes referenced: `/privacy`, `/terms`
- Static public assets: `/website/assets/...`
- Capability PDF: `/website/ramsport-capabilities.pdf`
- Additional static HTML asset: `/website/capabilities.html`
- Private/authenticated routes disallowed in robots: API, login, dashboard, admin, tracker, files, data-register, analysis workbenches, settings/profile, and related paths.

## Metadata observed

- `lang="en-GB"`
- Responsive viewport and charset present.
- Descriptive title and meta description present.
- Open Graph title, description, type, and image present.
- Twitter card type present.
- Manifest, icons, theme color, and font preloads present.
- No canonical link observed.
- No JSON-LD observed.
- No `og:url` observed.

## Sitemap observed

`src/app/sitemap.ts` currently emits: `/`, `/privacy`, `/terms`, `/login`.

The base URL is `NEXT_PUBLIC_APP_URL`, otherwise `http://localhost:3000`. This fallback is acceptable for local development but unsafe for a production sitemap/robots response.
