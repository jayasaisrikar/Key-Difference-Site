# Production acceptance checklist

This repository is not a production-ready replacement for KEY Difference. The following gates are intentionally not represented as passed.

| Area | Required evidence before cutover |
|---|---|
| Inventory | WordPress export, sitemap, post types, custom fields, redirects, media inventory; reconcile every historical URL. |
| Visual parity | Full-page desktop/tablet/mobile screenshot comparison of all route templates; verify exact brand assets, typography, layout, imagery, interactions. |
| UI scripts | Audit original scripts and recreate or safely retain navigation, menus, animation, tabs, accordions, sliders, Show More and cookie/consent behavior. |
| Publishing | Import all posts and assets including Ajax-only archives. Build native release/event templates, rich text editor, media selection, publish workflow, new entry routing, list pagination and feeds. |
| Pricing | Reconcile every package and purchase link against current product records; confirm promotional prices and packages. |
| Commerce | Controlled test transaction with owner approval; test cart persistence, account recovery, receipts, order history, tax, refunds, currency and payment callbacks. |
| Existing accounts | Review active customer and order records; do not move password hashes or personal data into Git. |
| Lead forms | Map each action and destination, confirm consent, validation, bot prevention, email delivery, conversion tracking. |
| Analytics | Identify real GTM/analytics tags, consent and conversion events; enable only approved integrations. |
| Distribution | Identify whether the legacy broadcast app and publisher plugin are operational; verify publisher contracts, authentication, reporting, and security before reuse. |
| SEO | Compare every canonical, page metadata, robots, schema, URL case, redirect, feed and sitemap; review staged indexing settings. |
| Security | Review all imported assets and source scripts, third-party domains, CSP, data retention, secrets, dependency audit, legacy SEO spam concern, admin access. |
| Performance | Measure actual Lighthouse/Core Web Vitals and server load before/after; no speed claims until measured. |
| Accessibility | Keyboard, focus, screen reader labels, contrast, responsive layout. |
| Deployment | Tested full backups and rollback, staging approval, DNS/TLS and monitoring. |

## Scope decisions

- Keep design unchanged. Snapshot-first rather than an invented redesign.
- Use local file-backed CMS for existing text and metadata; native structured content workflows and hosted editor access require additional implementation.
- Do not claim historical WordPress data or site content is included. No private access was available.
- Preserve commerce by redirecting to a separately validated backend, not by inventing payment flows. No legacy hostname is assumed.
- Keep Visenera, Frontierpolitan and Morty integrations out of the migration milestone.
