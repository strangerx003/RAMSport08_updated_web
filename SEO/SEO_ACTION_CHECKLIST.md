# SEO Action Checklist

- [ ] Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS production origin in every production environment.
- [ ] Add a production validation check that rejects localhost or missing public origin.
- [ ] Add `<link rel="canonical">` to the marketing page.
- [ ] Add `og:url`, `og:site_name`, `twitter:title`, `twitter:description`, and `twitter:image` with absolute URLs.
- [ ] Add validated JSON-LD for the real organization/product only.
- [ ] Decide whether `/login` belongs in the sitemap; generally exclude it if it is not a search landing page.
- [ ] Add `/website/capabilities.html` only if it is intended to be indexable and has a canonical URL.
- [ ] Confirm `/privacy`, `/terms`, assets, PDF, robots, and sitemap on the deployed origin.
- [ ] Connect Google Search Console and analytics; record a 28-day baseline.
- [ ] Build topic pages for high-intent RAMS searches only where each page has distinct, useful content.
