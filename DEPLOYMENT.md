# MontX Cloudflare deployment

This repository contains the existing V7.6 HTML/CSS/JavaScript website. It has **not** been rewritten in React.

## Cloudflare Workers (Git integration)

1. Cloudflare Dashboard → Workers & Pages → Create → Import a repository.
2. Select `montxnexus/montx-nexus` and the `main` branch.
3. Set project name `montx-nexus-preview` (or another unused test name).
4. With the repository's `wrangler.jsonc` Cloudflare can build public assets by running `node scripts/build-site.mjs`, then deploy `dist/`.
5. Keep this deployment separate from your production MontX website.

The build copies only website HTML, `assets/`, `sw.js`, `manifest.webmanifest` and `_headers`. No GitHub workflows or test source are placed in public assets.

## Safety / test data

Do not connect the test deployment to production Apps Script or production Sheets when testing write operations. Configure a separate test backend/account. Do not store credentials or access tokens in source code. Static app assets have not been validated against real backend permissions.

## Tests

GitHub Actions runs `.github/workflows/playwright.yml` to test route rendering, referenced static assets and horizontal overflow across simulated desktop and mobile browsers. Browser emulation is not physical-device testing. Authenticated workflows and production performance remain unverified.
