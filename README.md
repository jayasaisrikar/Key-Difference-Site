# KEY Difference — Astro + Keystatic migration kit

**Status: tested migration scaffold, not a completed production clone.** The design goal is to retain the existing site, not invent a redesign. The original website HTML, CSS, images, fonts, scripts, and private WordPress data are NOT included in this archive. The creation environment could not resolve keydifference.com or registry.npmjs.org. The TypeScript port has 23 passing dependency-free tests; the five real-parser tests, Astro build, and browser tests require npm packages that could not be installed here. Run the importer from a network that can reach the original website. No dependency installation or Astro/Keystatic build was possible in the creation environment.

## What this is

An Astro 5 / Node 22 server-rendered migration bridge that imports existing public HTML and assets instead of guessing the original design. It preserves the original markup and styles wherever possible, rewrites same-origin navigation and mirrors CSS, fonts and images. Keystatic manages selected plain-text blocks and SEO metadata through JSON collections. The HTML snapshots remain the rendering templates. This is intentionally not a fully componentized Astro rebuild or a complete CMS replacement; it is a visual-preservation-first starting point.

No new marketing copy, prices, fake testimonials, mock payments, mock customer accounts, or invented distribution features are bundled. The initial route seeds are based on the public audit, but route discovery is extended through sitemaps and links during import. The seed list is not a claim that every route exists or that every historical post is discoverable.

## 1. Start locally (macOS/Linux)

Prerequisites: Node 22.16 or newer, internet access to the original site and npm registry, and authorization to migrate the site. From the extracted directory:

```bash
npm install
npm run import:site
npm run dev
```

Open http://127.0.0.1:4321/ for the preview and http://127.0.0.1:4321/keystatic for local editing. The local CMS is enabled only by the Astro dev command; do not expose it to the public. The project intentionally does not ship a lockfile because npm resolution could not be completed here; after installation succeeds, commit the generated package-lock.json and use npm ci in CI.

The first import is conservative: it strips executable scripts and embeds, and disables forms. Therefore mobile menu toggles, sliders, accordions, page animations, dynamic pagination, external embeds, analytics and other script-dependent behavior may not work yet. This is a deliberate safety default, not parity. Review `reports/import-report.json` for every asset failure, external asset, script, form, redirect and unvisited route.

## 2. Import options

```bash
npm run import:site -- --help
npm run import:site -- --source https://keydifference.com --max-pages 1500 --max-assets 15000 --delay 0.25 --output ./second-import
```

The import requests only the supplied site origin and explicitly approved asset origins. It discovers links and sitemap entries, excludes account/cart/checkout/private routes, and does not submit forms or buy products. External assets that were not mirrored remain referenced and are listed in the report. If the site's original assets are hosted on other domains, approve those origins with repeated `--asset-origin https://example-cdn.com` flags after reviewing the report. A separate output directory protects existing editorial changes. Never replace edited data without a backup and reconciliation. `--include-scripts` is opt-in and should be used only with reviewed source HTML/scripts on an isolated staging host; it is not a substitute for auditing legacy WordPress JavaScript. The crawler does not execute JavaScript; it may miss Ajax-loaded posts, dynamically generated links, infinite scroll results and lazy media. Supply additional known routes as a JSON list using `--routes`.

## 3. Keystatic scope

Each imported page receives a stable internal ID, its original route, browser title, meta description and selected text-only heading/paragraph/list elements. It is possible to change those blocks without altering layout or CSS. Nested rich text, images, menus, linked text, complex article bodies, pricing table layouts and arbitrary WordPress fields are not fully editable by this initial schema. Adding a CMS entry alone does not create a new route: new releases, events and pages need native templates and collection-backed routing as the next development milestone. Do not rename the stable file/entry name, route or block IDs. Files under `snapshots/`, `content/` and `public/_kd-assets/` are the imported source of truth; keep them under version control after approval. A production GitHub-backed Keystatic deployment is not configured because repository permissions, OAuth credentials, and rebuild hooks are not available. This project provides local Keystatic editing followed by commit/build/deploy.

## 3a. Component-built pages (Wire home)

`/wire/` is no longer served from a snapshot. It is built from Astro components and edited in Keystatic under **Wire (components)**:

- **Wire home page (/wire/)** → `content/wire/home.json`: every section, including adding, removing and reordering logos, feature cards, comparison rows and columns, steps, success stories, testimonials and FAQs. Images can be replaced by uploading (files go to `public/uploads/`).
- **Wire header, footer & popups** → `content/wire/chrome.json`: menu, buttons, logos, social links, address, legal links, the "View All" publishers popup and the "About" popup.

Text fields accept `**bold**`, `*italic*`, `==highlight==`, `[label](url)` and line breaks (`src/lib/md.ts`). Everything else is escaped.

How it is put together:

- `src/pages/wire/index.astro` composes the section components in `src/components/wire/`.
- `src/components/el/` holds Elementor primitives (`El`, `Heading`, `Button`, `Image`, `ImageCarousel`, …). `El` looks up each element's original classes and settings in `meta.json` by element ID, so the original stylesheets still apply and the page matches the live site. Extra list items reuse the styling of the existing ones.
- `src/layouts/WireLayout.astro` loads the original theme CSS (`wire/head.html`) and Elementor runtime scripts (`wire/body-end.html`), which power the carousels, accordion and popups.
- `npm run extract:wire` regenerates those files from the imported `/wire/` snapshot. It does not overwrite `content/wire/*.json` unless you pass `--force`.

Limits: styling (colours, spacing, fonts) is not edited in Keystatic. It comes from the original stylesheets. Adding brand-new section types or new pages still needs a developer to create a component. All other routes are still served from snapshots, and their old `/wire/` entry under "Corporate and Wire pages" is no longer used. In production, content is bundled at build time, so rebuild after editing.

## 3a-2. Component-built Wire pages (all other /wire/ pages)

Every other Wire page (pricing and the three coverage reports, other distribution, about us, editorial guidelines, events, newsroom, success stories, privacy policy, terms of service) is also built from components, edited in Keystatic under **Wire pages**:

- Each page has SEO fields and a list of **sections**. Sections can be renamed, hidden and dragged to reorder.
- Inside a section, every heading, text block, image, button and bullet list is an editable block. Text that has special styling is kept as HTML so nothing changes visually.
- Spacers, dividers, logo carousels, post loops and cart buttons keep their original markup and are not edited in Keystatic.

How it works: `npm run extract:wire-pages` reads each page's snapshot and writes its structure to `src/components/wire/pages/<slug>.layout.json`, its own CSS/scripts to `src/layouts/wire/pages/`, and its content to `content/wire/pages/<slug>.json` (only overwritten with `--force`). `src/pages/wire/[...slug].astro` renders the page with `WireNode.astro`, which rebuilds each Elementor element with the shared primitives. `npm run diff:wire-pages` (needs the dev server on port 4399) pixel-compares every page with its original snapshot; all pages are within 0.04%.

## 3a-3. Component-built main pages (keydifference.com)

The main pages are built from components too: `/`, `/labs/`, `/media/`, `/lisk/`, `/ecosystem/`, `/contact-us/`, `/apply-now/`, `/apply-for-acceleration/`, `/apply-for-investment/`, `/inquire-for-marketing/`, `/jobs/`, `/join-the-team/`, `/blog/`, `/privacy-policy/`, `/start/`. Edit them in Keystatic under **Main site pages**, and their shared headers and footers under **Main site headers & footers** (one entry per header/footer template, so a change applies to every page that uses it).

- `npm run extract:site-pages` (script: `scripts/extract-site-pages.ts`) splits each page into its header template, page body and footer template, using the same converter as the Wire pages (`scripts/lib/elementor.ts`). The rest of the original `<body>` is kept as a frame, so wrappers, popups and scripts stay identical.
- `src/pages/[...path].astro` renders these pages from components and serves every other route (blog posts, products, press releases, old pages) from its snapshot as before.
- `npm run diff:site-pages` pixel-compares them with their snapshots (dev server on port 4399). 13 of 15 are identical; Labs and Lisk differ only by scroll-animated carousels.

Not converted: blog posts and product pages (WordPress post/product templates) and the old draft pages `/home3/`–`/home5/`, `/test/`, `/community/`. The contact/apply forms are QuillForms (a WordPress plugin) and do not work outside WordPress; they need a replacement form.

## 3a-4. Live content from WordPress (blog posts and newsroom)

Blog posts and newsroom press releases are not copied into this project. They are read from the keydifference.com WordPress REST API on each request (cached in memory for 5 minutes), so anything published in WordPress appears here automatically. Pages stay in Keystatic.

| URL | Source |
| --- | --- |
| `/newsroom/<slug>/` | Keystatic article if one exists, else WordPress `newsroom` post |
| `/newsroom/`, `/newsroom/page/<n>/` | WordPress `newsroom` archive |
| `/<slug>/` (not a page) | WordPress blog post |
| list on `/wire/newsroom/` (+ "Show More" via `/wire/newsroom/<n>/`) | Keystatic articles, then WordPress `newsroom` |
| list on `/blog/` | WordPress posts |
| `/case-studies/<slug>/` | WordPress `case-studies` post (Crypto Publications from ACF `publications` if exposed) |
| list on `/wire/success-stories/`, Success Stories on `/wire/` (3 latest) | WordPress case studies (the `/wire/` section falls back to its Keystatic items if WordPress is unreachable) |
| `/jobs/<slug>/`, list on `/jobs/` | WordPress `thjm_jobs` (ThemeHigh Job Manager); location and job type from its taxonomies |

- Code: `src/lib/wp.ts` (API client), `src/lib/render-wp.ts` (fills the theme templates in `src/templates/`), `src/lib/live-lists.ts` (lists inside component pages).
- Settings: `WP_URL` (default `https://keydifference.com`), `WP_NEWSROOM_TYPE` / `WP_CASE_STUDIES_TYPE` / `WP_JOBS_TYPE` (REST bases, defaults `newsroom`, `case-studies`, `thjm_jobs`), `WP_CACHE_SECONDS` (default 300).
- Job apply forms are the WordPress plugin's and do not work outside WordPress.
- Each custom post type (newsroom, case studies, jobs) must be exposed in the REST API (`show_in_rest`). The dateline location is read from an ACF field `location` (`acf.location`) if WordPress exposes it; otherwise it is left out.
- If WordPress is unreachable, archive pages return 503 and single posts 404; pages are unaffected.
- Local testing without the real API: `npm run mock:wp` (serves `tests/fixtures/wp-*.json` on port 4500), then `WP_URL=http://127.0.0.1:4500 npm run dev`.

## 3b. Writing newsroom articles

Keystatic → **Newsroom → Newsroom articles**: headline, URL slug, date, location, byline, featured image, SEO description, a draft switch and the article body (headings, bold, links, lists, images). Saved to `content/articles/<slug>.mdoc`.

- Each article is served at `/newsroom/<slug>/` using an imported press release as its template (`src/lib/articles.ts`), so it looks like the existing posts.
- Published articles appear first, newest first, on `/wire/newsroom/`.
- Drafts are hidden. In production, rebuild after adding articles.

## 3c. KD Wire sector packages and Stripe checkout

- Sector pages `/wire/ai/`, `/wire/robotics/`, `/wire/longevity/`, `/wire/forex/` (`src/pages/wire/<slug>.astro` → `src/components/wire/sector/`). `/wire/pricing/` also lists them after its first section.
- Data: `src/data/kdw-packages.json`, generated from the KD Wire packages Google Sheet (Packages / Outlets / Components tabs), **public fields only**: package name, price, outlets, Domain Rating, organic traffic, Stripe link. This repo is public: costs, margins and partner rates must never be added. `tests/checkout.test.ts` fails if such a key appears. A sector appears on the site only when its packages are added to this file (only "Ready to sell" packages are in it).
- Payment: Stripe Payment Links (live account), one per package, including the seven existing /wire/pricing/ packages. Their old WooCommerce "Get Started" buttons are rewritten to the Stripe links at render (`rewriteCartButtons` in `src/lib/checkout.ts`). After payment Stripe shows a confirmation asking the client to email their release to wire@keydifference.com.
- WooCommerce is retired: `/cart/`, `/checkout/`, `/my-account/`, `/shop/`, `/product/*` 301 to `/wire/pricing/`, and `?add-to-cart=<id>` 302s to that package's Stripe link (unless `LEGACY_ORIGIN` is set).

## 4. Commerce and accounts

Cart, checkout, my-account and add-to-cart requests return HTTP 503 unless `LEGACY_ORIGIN` is configured with a separate, verified HTTPS backend origin. Configure it only after confirming WordPress/WooCommerce is working at that host, including cookies, checkout callbacks, products, tax, payment provider credentials, account login and password recovery. Example (illustrative hostname, not a discovered live service):

```bash
LEGACY_ORIGIN=https://legacy.example.com npm run dev
```

When configured, the Astro route redirects to that backend with its original path and query. It does not proxy credentials, implement checkout, store payment data or migrate historical orders. All imported forms are disabled pending explicit integration mapping. Private WordPress endpoints are not exposed. Existing direct links to external Typeform, Beehiiv, social networks and other services are retained from the imported markup; their destination workflows must be tested by the owner. Legacy Wire subdomains are out of scope until security and source audits are complete.

## 5. Run tests and compare actual visuals

```bash
npm test
npx playwright install chromium
npm run test:browser:fixture
# With the real site imported and Astro running:
npm run test:browser -- --source https://keydifference.com --target http://127.0.0.1:4321
```

All authored application, migration and test source is TypeScript. Node 22 executes the scripts directly with native type stripping. There is no separate language runtime or virtual environment. Astro produces its usual JavaScript build output. `npm run test:core` runs the dependency-free tests; `npm run test:importer` exercises the real Cheerio parser. `npm test` runs both. `npm run check` checks types after installation. Tests use a synthetic local site, never fabricated KEY Difference content. The HTTP integration fixture exercises the actual migration rendering module without Astro, not the Astro adapter. Browser screenshots and diffs are generated in reports/visual for 1440x900, 768x1024 and 390x844; review all differing areas manually. The test fails if any comparison exceeds its configurable pixel threshold or detects navigation/request/page errors. Dynamic widgets and live dates can introduce legitimate differences. A failed visual test must be resolved or explicitly accepted before deployment.

## 6. Build and deployment (only after import and validation)

```bash
npm run build
HOST=127.0.0.1 PORT=4321 npm start
# or build a Docker image from the populated project
# docker build -t keydifference-astro .
```

Run the standalone server from the project working directory containing `snapshots/` and `content/`. The provided Dockerfile copies these folders and builds with Astro. The production server does not expose the local CMS. By default pages are `noindex` and robots disallows crawling; enable `KD_ENABLE_INDEXING=1` only after SEO and live-domain verification, and review the generated sitemap first. It is not a full SEO parity audit (Open Graph, alternate feeds, and per-page SEO directives require review). Configure environment variables through the deployment platform; `.env.example` is documentation, not automatically loaded into the standalone process. Keep the existing WordPress deployment available and plan reversible DNS/traffic cutover. Do not deploy this scaffold directly over production before reviewing `docs/ACCEPTANCE.md`.

## Included files

- `astro.config.ts`, `keystatic.config.ts`, `package.json`: stack configuration.
- `scripts/import-site.ts`: bounded public crawler and asset copier.
- `scripts/routes.json`: public audit route seed list.
- `src/lib/site.ts`: HTML overlay, routing, commerce handoff and error handling.
- `src/pages/`: Astro endpoints including robots and sitemap.
- `scripts/visual-check.ts`: browser comparison harness.
- `tests/`: automated tests and fixture servers.
- `docs/ACCEPTANCE.md`: launch checklist and migration gaps.
- `docs/TEST-RESULTS.md`: actual test evidence and blockers.

Official references: https://docs.astro.build/en/guides/on-demand-rendering/ ; https://docs.astro.build/en/guides/integrations-guide/node/ ; https://keystatic.com/docs/installation-astro ; https://keystatic.com/docs/format-options
