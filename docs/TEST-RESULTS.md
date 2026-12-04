# Test results — TypeScript revision (2026-12-01)

| Test | Actual outcome |
|---|---|
| `npm run test:core` | 23 passed, 0 failed. Includes 16 rendering/routing tests and 7 importer/network/HTTP/visual-metric tests. |
| Importer HTTP integration in core tests | Passed against local fixture servers with an injected fixture parser; this does not test Cheerio or the Astro adapter. |
| `npm run test:importer` | Attempted: 5 tests blocked with `ERR_MODULE_NOT_FOUND` for Cheerio. The parser itself was not exercised. |
| TypeScript type check | Partial only: global tsc reported missing package declarations for Cheerio, Playwright and PNGJS. Full project type check is not certified. |
| npm registry access | Blocked: `EAI_AGAIN registry.npmjs.org`. |
| Playwright browser comparison | Not executed for this revision: browser npm dependencies unavailable. |
| Live asset import, Astro build, Keystatic editor | Not executed. Original assets are not bundled. |
| Real checkout, live visual/functional parity, full SEO verification | Not tested. |

All authored executable project source is TypeScript; no separate language runtime is needed. The included core log records the actual passing run; the importer log records the dependency failure. Run `npm install`, `npm test`, `npm run check`, `npx playwright install chromium`, `npm run test:browser:fixture`, and the production build on an internet-connected machine. Do not interpret the fixture test results as proof of production parity.
