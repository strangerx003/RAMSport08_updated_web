# RAMSport SEO Audit

Audit date: 2026-12-23  
Scope: local repository and public marketing surface in `public/website/marketing-index.html`; no production crawl or Search Console data was available.

## Executive summary

The landing page has a strong, relevant title and description, clear product positioning, semantic sections, accessible navigation, a contact conversion path, and useful FAQ content. The highest-impact SEO risks are technical rather than copy-related: the sitemap is incomplete, the canonical/public URL is not declared, structured data is absent, and the generated robots/sitemap URLs fall back to localhost when `NEXT_PUBLIC_APP_URL` is missing.

## Findings

| Priority | Finding | Evidence | Recommendation |
|---|---|---|---|
| P0 | Sitemap URL can point to localhost | `src/app/sitemap.ts` and `src/app/robots.ts` use `http://localhost:3000` as fallback | Require `NEXT_PUBLIC_APP_URL` in production and fail deployment if absent; use the real HTTPS origin. |
| P1 | Sitemap omits the main public marketing asset and capability page | Sitemap only lists `/`, `/privacy`, `/terms`, `/login`; public content also includes `/website/capabilities.html` and a capability PDF | Decide which public URLs should rank, then include them with accurate `lastModified`, `changeFrequency`, and priority. Keep login out if it is not a search landing page. |
| P1 | No canonical URL | `marketing-index.html` has no `rel="canonical"` | Add an absolute canonical link to the production home URL. |
| P1 | No JSON-LD structured data | No `application/ld+json` found in the landing page | Add Organization/SoftwareApplication/WebSite schema; add FAQPage only when the visible FAQ is maintained as the source of truth. |
| P1 | Social metadata is incomplete | OG title/description/image exist, but `og:url`, `og:site_name`, `twitter:title`, `twitter:description`, and `twitter:image` are absent | Add complete absolute social metadata and verify the image dimensions/preview. |
| P2 | SEO landing-page architecture is thin | Product/modules/method sections are on one page; app routes are intentionally private | Add indexable, genuinely useful pages for high-intent topics such as RAMS software, FMEA/FMECA software, reliability block diagram analysis, Weibull analysis, and MIL-HDBK-217F prediction. Avoid doorway pages and duplicate copy. |
| P2 | Image alt text is not descriptive for the brand mark | Logo images use `alt=""` | Decorative use is valid when adjacent text names RAMSport; retain if intentional. If the image is the only brand link label in any context, use meaningful alt text. |
| P2 | Public URL consistency needs verification | HTML uses `/website/...` assets while app route serves the landing page at `/` | Crawl the deployed origin and confirm every asset, privacy, terms, PDF, robots, and sitemap URL returns the intended status and content type. |
| P3 | No visible author/entity trust signals | Page has product claims and standards references but no organization/legal publisher block | Add a concise company identity, location/market served, contact details, and links to privacy/terms where true. Do not invent credentials or certifications. |
| P3 | No measurement evidence | No Search Console, analytics, Bing, or backlink data was supplied | Connect these sources before making traffic/ranking conclusions; baseline indexation, queries, CTR, conversions, and referring domains. |

## Strengths

- Title and meta description directly describe the product and its core methods.
- One clear H1 and substantial visible copy support topical relevance.
- FAQ content answers qualification questions and supports conversion.
- Skip link, labeled primary navigation, semantic headings, and form labels support accessibility and discoverability.
- `robots.ts` and static `robots.txt` both protect private application routes.
- Private workbench routes are not presented as public SEO landing pages, which is appropriate for an authenticated product.

## Recommended order of work

1. Set and validate the production HTTPS origin; remove localhost fallbacks for deploys.
2. Add canonical and complete social metadata.
3. Add Organization, SoftwareApplication, WebSite, and carefully maintained FAQ schema.
4. Expand the sitemap only with public, indexable URLs that return 200.
5. Create a small cluster of high-intent technical landing pages with unique evidence-led content and strong internal links to the enquiry CTA.
6. Connect Search Console/analytics and establish a 28-day baseline.

## Limitations

This is a code/content audit, not a live crawl. It does not claim current rankings, index coverage, backlinks, Core Web Vitals, or conversion performance. Those require the deployed URL and connected measurement sources.
