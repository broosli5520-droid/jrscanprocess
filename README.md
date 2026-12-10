# JR Scan Process — website and dashboard

A multi-page website in a dark **liquid glass** design, with a WhatsApp-connected order and quotation system with WhatsApp artwork exchange and order tracking, and a full admin dashboard. It runs as **one Cloudflare Worker** with **D1** (database).

## Stack

| Part | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, plain CSS with design tokens |
| Motion | CSS transitions, Lenis smooth scrolling (desktop only) |
| Backend | Cloudflare Worker using Hono |
| Data | Cloudflare D1 (SQLite) with migrations and seed data |
| Files | Static assets and HTTPS image links; artwork via WhatsApp |
| Fonts | Instrument Sans, self-hosted via Fontsource (SIL Open Font License) |
| Tests | Vitest (unit), Playwright for Python (end-to-end, multiple screen widths) |

All dependencies are free and open source. No paid services are required. Cloudflare's free plan is enough to start.

## Project structure

```
src/            React site and admin dashboard
  components/   Layout (glass menu + footer), page sections, UI
  pages/        Public pages (Home, Services, Portfolio, Info, Forms…)
  admin/        Dashboard (orders, content, page builder, media, settings, users…)
worker/         Cloudflare Worker: API, auth, uploads, SEO/meta injection, sitemap
shared/         Content model shared by the dashboard forms and the API validation
migrations/     0001_init.sql (schema), 0002_seed.sql (starter content), 0003_media_urls.sql
scripts/        seed generator, static preview builder
tests/          unit/ (Vitest) and e2e/ (Playwright)
```

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars          # then set SETUP_TOKEN
npm run build
npm run db:migrate:local
npx wrangler dev --local --port 8787 --var COOKIE_SECURE:false     # open http://127.0.0.1:8787
```

Open `/admin`. Because no user exists yet, it asks for the **SETUP_TOKEN** and creates the owner account. No password is stored in the code.

For frontend-only work with hot reload, run `npx wrangler dev --local` in one terminal and `npm run dev` in another. Vite proxies `/api` and `/media` to the Worker.

Rebuild the starter content with `node scripts/seed.mjs`, then reset the local database (`rm -rf .wrangler/state && npm run db:migrate:local`).

## Tests

```bash
npm test                                  # unit tests
npx wrangler dev --local --port 8787 --var COOKIE_SECURE:false &    # with a fresh DB and an owner account created
ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run test:e2e
```

The end-to-end suite covers public routes, orders, tracking, admin editing, image URLs and authorization. Updated suite requires a fresh local deployment. Full runtime testing of this revision is pending.

## What is real and what is a placeholder

**Not verified yet.** The business details below are not verified, and the dashboard's overview shows a checklist for them:

- Phone number, address, email, WhatsApp number and hours. These are empty until confirmed in **Site settings**.
- The services list. These are researched *candidate* services, each marked **Unverified** until the business ticks "Confirmed by JR Scan Process".
- Photos and portfolio. There are none yet. Every image slot shows a soft glass frame with the logo until the studio uploads its own photos in the dashboard (hero photo and studio photo in **Pages & sections**, service photos in **Services**, projects in **Portfolio**). They appear on the site automatically. The Work section on the home page stays hidden until the first project is published.
- Testimonials. There are none. The section only appears once a testimonial is marked as verified.

Nothing on the site invents clients, equipment, statistics or years of experience.

## Scope notes (honest list)

- **Images:** use direct HTTPS URLs in the media library; existing bundled assets are unchanged. Binary uploads are not supported.
- **Urdu (RTL):** not built. The content model is per-page JSON, so a second language can be added as `pages` rows with a `lang` key and `dir="rtl"` on the root. This needs further work.
- **Visual page builder:** edits section order, visibility, text, images, background and animation preset for every page, with desktop and mobile live preview, draft, publish, revision history and restore. Arbitrary new layouts need code, by design, so that no executable content can be stored.
- **Page speed:** no 3D or heavy libraries. The main script is about 62 KB gzipped. Lighthouse scores have **not** been measured yet. Measure them after deployment on the real domain.
- **WhatsApp:** the site opens WhatsApp with the message pre-filled, and the customer presses send. Automatic sending needs the WhatsApp Business Cloud API. See DEPLOYMENT.md.
- **Turnstile:** supported on the order and contact forms. Set the site key in the dashboard and `TURNSTILE_SECRET` as a secret.

See **DEPLOYMENT.md**, **ADMIN_GUIDE.md** and **ASSET_LICENSES.md**.
