# Deployment (Cloudflare Pages)

The site runs as a **Cloudflare Pages** project with D1 (database) and R2 (file storage). The free plan is enough to start.

How it works: `npm run build` puts the website in `dist/` and bundles the API (`worker/`) into `dist/_worker.js`. Pages runs that file in front of the site ("advanced mode"), so the website, API, admin panel and media all live on one `*.pages.dev` address.

## Option A — from your computer (quickest)

```bash
npm install
npx wrangler login

# 1. Database — copy the printed database_id into wrangler.jsonc → d1_databases[0].database_id
npx wrangler d1 create jr_db

# 2. File storage
npx wrangler r2 bucket create jr-files

# 3. Tables + starter content
npm run db:migrate:remote

# 4. Create the Pages project and deploy
npx wrangler pages project create jr-scan-process --production-branch main
npm run deploy

# 5. Secrets (never put these in code), then deploy once more so they apply
npx wrangler pages secret put SETUP_TOKEN --project-name jr-scan-process       # long random string, used once to create the owner
npx wrangler pages secret put SIGNING_SECRET --project-name jr-scan-process    # 32+ random characters, signs private download links
npx wrangler pages secret put TURNSTILE_SECRET --project-name jr-scan-process  # optional (Cloudflare Turnstile)
npm run deploy
```

Open `https://jr-scan-process.pages.dev/admin`, enter the SETUP_TOKEN and create the owner account. After that, setup is locked.

## Option B — GitHub + Pages dashboard (auto-deploy on every push)

1. Push this folder to a GitHub repository (do **not** commit `.dev.vars`).
2. Create the D1 database and R2 bucket (steps 1–3 above), and put the database_id in `wrangler.jsonc`.
3. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → choose the repo.
   - Build command: `npm run build`
   - Build output directory: `dist`
4. The D1 and R2 bindings and the variables are read from `wrangler.jsonc`. Add the secrets under **Settings → Variables and Secrets** (SETUP_TOKEN, SIGNING_SECRET, optional TURNSTILE_SECRET), then **Retry deployment**.

## Settings in wrangler.jsonc

- `SITE_URL` — your real address (e.g. `https://jrscanprocess.com`). Used for canonical URLs, the sitemap and Open Graph tags.
- `COOKIE_SECURE` — keep `"true"` in production (secure cookies + HSTS). Local testing uses `false` from `.dev.vars`.
- `MAX_UPLOAD_MB` — upload limit (default 50).

## Custom domain

**Workers & Pages → jr-scan-process → Custom domains → Set up a custom domain.** Then update `SITE_URL` and deploy again.

## Local testing

```bash
cp .dev.vars.example .dev.vars   # then fill in local values
npm run preview                  # builds, creates local tables, runs at http://127.0.0.1:8787
```

## Daily housekeeping

Pages has no scheduled jobs, so housekeeping runs by itself in the background the first time the dashboard is opened each day: it removes uploads never sent with an order (after 24 h), clears expired sign-ins and closes orders left "Ready" for 14 days.

## Search engines

- Submit `https://your-domain/sitemap.xml` in Google Search Console. The sitemap is generated live from the database.
- `robots.txt` blocks `/admin`, `/api/` and `/track-order`.
- Titles, descriptions, canonical URLs, Open Graph and JSON-LD (LocalBusiness, Service, BreadcrumbList) are added on the server.
- Business address and phone go into structured data only after they are marked **confirmed** in Site settings.

## Backups

- **Content:** Dashboard → Backup & export → *Download content backup* (JSON). Restore from the same page.
- **Database:** `npx wrangler d1 export jr_db --remote --output=backup.sql`
- **Files:** R2 bucket `jr-files` (customer artwork in `orders/`, site media in `media/`).
- **Point-in-time recovery:** `npx wrangler d1 time-travel restore jr_db --timestamp=…` (last 30 days).

## Optional: automatic WhatsApp messages

By default the customer's own WhatsApp opens with the order typed in; nothing is sent automatically. Sending from the business number automatically needs Meta's **WhatsApp Business Cloud API** (business verification, per-conversation pricing). Add `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` as secrets and call the Graph API from the order `PATCH` handler in `worker/routes/admin.ts`.

## Security summary

| Area | How it is handled |
|---|---|
| Passwords | PBKDF2-SHA256 (100k iterations), random salt per user |
| Sessions | HttpOnly, SameSite=Strict, Secure cookies; 12-hour expiry; stored hashed in D1 |
| CSRF | Every state-changing admin request must send the session's CSRF token |
| Roles | Owner, Editor and Viewer, checked on the server for every request |
| Rate limiting | Login, setup, uploads, orders and tracking limited per IP |
| Uploads | Extension allow-list, size limit, magic-byte check, scripted SVGs rejected. Customer files are private, served only via 15-minute signed links to signed-in staff |
| Tracking | Needs the reference **and** a private 8-character code (stored hashed) |
| Headers | CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors 'self', HSTS (production) |
| Audit | Sign-ins and every change logged with user and IP |
| SQL | Parameterised queries only; table/column names from a fixed allow-list |
