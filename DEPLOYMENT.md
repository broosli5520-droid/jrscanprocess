# Deployment (Cloudflare)

Everything runs on one Cloudflare Worker with D1 and R2. The free plan is enough to start.

## 1. One-time setup

```bash
npm install
npx wrangler login

# Database
npx wrangler d1 create jr_db
# copy the printed database_id into wrangler.jsonc → d1_databases[0].database_id

# File storage
npx wrangler r2 bucket create jr-files

# Secrets (never put these in code)
npx wrangler secret put SETUP_TOKEN        # long random string, used once to create the owner
npx wrangler secret put SIGNING_SECRET     # 32+ random characters, signs private download links
npx wrangler secret put TURNSTILE_SECRET   # optional: Cloudflare Turnstile secret key
```

In `wrangler.jsonc`, set:

- `SITE_URL` to your real address, e.g. `https://jrscanprocess.com`. This is used for canonical URLs, the sitemap and Open Graph tags.
- `COOKIE_SECURE` to `"true"` in production, which enables secure cookies and HSTS.
- `MAX_UPLOAD_MB` to the upload limit you want (default 50).

## 2. Create tables and starter content

```bash
npm run db:migrate:remote
```

## 3. Deploy

```bash
npm run deploy        # builds the site and deploys the Worker with its assets
```

Then open `https://<your-worker>.workers.dev/admin`, enter the SETUP_TOKEN and create the owner account. After that, setup is locked.

## 4. Custom domain

In the Cloudflare dashboard, go to **Workers & Pages → jr-scan-process → Settings → Domains & Routes → Add custom domain**. Afterwards update `SITE_URL` and redeploy.

## 5. Search engines

- Submit `https://your-domain/sitemap.xml` in Google Search Console. The sitemap is generated live from the database.
- `robots.txt` blocks `/admin`, `/api/` and `/track-order`.
- Each page's title, description, canonical URL, Open Graph tags and JSON-LD (LocalBusiness, Service and BreadcrumbList) are added on the server, so crawlers see them without running JavaScript.
- Business address and phone are added to structured data only after they are marked **confirmed** in Site settings.

## 6. Backups

- **Content:** Dashboard → Backup & export → *Download content backup* (JSON). Restore from the same page.
- **Database:** `npx wrangler d1 export jr_db --remote --output=backup.sql`
- **Files:** copy the R2 bucket with `rclone` or the Cloudflare dashboard. Customer artwork is in `orders/` and site media is in `media/`.
- **Database point-in-time recovery:** D1 Time Travel can restore any minute from the last 30 days: `npx wrangler d1 time-travel restore jr_db --timestamp=…`

## 7. Optional: automatic WhatsApp messages

By default the customer's own WhatsApp opens with the order typed in, and nothing is sent automatically. To send messages from the business number automatically (for example "your quotation is ready"), you need a **WhatsApp Business Cloud API** account from Meta, which has per-conversation pricing. Add its token as a secret (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`) and call the Graph API from `worker/routes/admin.ts` in the order `PATCH` handler. This is not enabled, because it needs Meta business verification.

## 8. Security summary

| Area | How it is handled |
|---|---|
| Passwords | PBKDF2-SHA256 (100k iterations, the Workers maximum), random salt per user |
| Sessions | HttpOnly, SameSite=Strict, Secure cookies; 12-hour expiry; stored hashed in D1 |
| CSRF | Every state-changing admin request must send the session's CSRF token |
| Roles | Owner, Editor and Viewer, checked on the server for every request |
| Rate limiting | Login, setup, uploads, orders and tracking are limited per IP (D1 counters) |
| Uploads | Extension allow-list, size limit, magic-byte check, SVGs with scripts rejected. Customer files are never public and are served only through 15-minute signed links to signed-in staff |
| Tracking | Needs the reference **and** a private 8-character code (stored hashed) |
| Headers | CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, frame-ancestors 'none', HSTS (production) |
| Audit | Sign-ins and every change are logged with user and IP (Dashboard → Activity log) |
| SQL | Parameterised queries only. Table and column names come from a fixed allow-list |

