# JR Scan Process — website and dashboard

A multi-page website in a **liquid glass** design (light and dark mode), with a WhatsApp-connected order and quotation system with private file uploads and order tracking, and a full admin dashboard. It runs on **Cloudflare Pages** (the API is bundled into `dist/_worker.js`) with **D1** (database) and **R2** (files).

## Stack

| Part | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, plain CSS with design tokens |
| Motion | CSS transitions, Lenis smooth scrolling (desktop only) |
| Backend | Hono API running on Cloudflare Pages (advanced mode) |
| Data | Cloudflare D1 (SQLite) with migrations and seed data |
| Files | Cloudflare R2: public media under `media/`, private customer artwork under `orders/` |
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
migrations/     0001_init.sql (schema), 0002_seed.sql (starter content)
scripts/        seed generator, static preview builder
tests/          unit/ (Vitest) and e2e/ (Playwright)
```

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars          # then set SETUP_TOKEN and SIGNING_SECRET
npm run build
npm run db:migrate:local
npx wrangler dev --local --port 8787     # open http://127.0.0.1:8787
```

Open `/admin`. Because no user exists yet, it asks for the **SETUP_TOKEN** and creates the owner account. No password is stored in the code.

For frontend-only work with hot reload, run `npm run worker:dev` (after `npm run build`) in one terminal and `npm run dev` in another. Vite proxies `/api` and `/media` to the Worker.

Rebuild the starter content with `node scripts/seed.mjs`, then reset the local database (`rm -rf .wrangler/state && npm run db:migrate:local`).

## Tests

```bash
npm test                                  # unit tests
npx wrangler dev --local --port 8787 &    # with a fresh DB and an owner account created
ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run test:e2e
```

The end-to-end suite checks every public route at 320, 390, 768, 1024 and 1440 px: status code, H1, console errors and horizontal overflow. It then runs the full journey: building a quote basket, uploading a file (a fake PDF is rejected), submitting, tracking with the private code, admin sign-in, changing status and quotation, downloading the attachment, creating a service, editing a page in draft, publishing it, restoring a revision, validating settings, uploading media, and the security checks (no session → 401, forged link → 403, missing CSRF header → 403).

**Last run:** 386 checks passed, 0 failed, plus 13 unit tests.

## What is real and what is a placeholder

**Not verified yet.** The business details below are not verified, and the dashboard's overview shows a checklist for them:

- Phone number, address, email, WhatsApp number and hours. These are empty until confirmed in **Site settings**.
- The services list. These are researched *candidate* services, each marked **Unverified** until the business ticks "Confirmed by JR Scan Process".
- Photos and portfolio. There are none yet. Every image slot shows a soft glass frame with the logo until the studio uploads its own photos in the dashboard (hero photo and studio photo in **Pages & sections**, service photos in **Services**, projects in **Portfolio**). They appear on the site automatically. The Work section on the home page stays hidden until the first project is published.
- Testimonials. There are none. The section only appears once a testimonial is marked as verified.

Nothing on the site invents clients, equipment, statistics or years of experience.

## Scope notes (honest list)

- **Images:** uploads are stored as sent. There is no automatic resizing or AVIF/WebP conversion and no `srcset`, because that needs Cloudflare Images or Image Resizing (a paid add-on). The demo images are already WebP. Upload images at about 2000 px on the long edge.
- **Urdu (RTL):** not built. The content model is per-page JSON, so a second language can be added as `pages` rows with a `lang` key and `dir="rtl"` on the root. This needs further work.
- **Visual page builder:** edits section order, visibility, text, images, background and animation preset for every page, with desktop and mobile live preview, draft, publish, revision history and restore. Arbitrary new layouts need code, by design, so that no executable content can be stored.
- **Page speed:** no 3D or heavy libraries. The main script is about 62 KB gzipped. Lighthouse scores have **not** been measured yet. Measure them after deployment on the real domain.
- **WhatsApp:** the site opens WhatsApp with the message pre-filled, and the customer presses send. Automatic sending needs the WhatsApp Business Cloud API. See DEPLOYMENT.md.
- **Turnstile:** supported on the order and contact forms. Set the site key in the dashboard and `TURNSTILE_SECRET` as a secret.

See **DEPLOYMENT.md**, **ADMIN_GUIDE.md** and **ASSET_LICENSES.md**.
