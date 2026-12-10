# Deploy JR Scan Process — Workers Free + D1 Free

No object-storage subscription or payment card is required by this architecture. Stay within Workers and D1 free quotas. Public images use existing static assets or direct HTTPS links; customer artwork is sent manually in WhatsApp.

## Dashboard deployment
1. In Cloudflare Storage & databases → D1, create `jr_db` (or reuse your existing database). The existing database ID supplied by the owner is already configured in `wrangler.jsonc`.
2. Keep the Worker name `jrscanprocess`. Leave `SITE_URL` empty to derive the URL from the request, or set it to your canonical HTTPS domain. Keep `COOKIE_SECURE` true in production.
3. Upload the extracted project files to the root of the GitHub main branch, replacing old files. Do not upload only the ZIP. Include the migrations folder and all source files.
4. In Workers & Pages → jrscanprocess → Settings → Builds, set root `/`, branch `main`, build command `npm run build`, deploy command `npx wrangler deploy`. Save and trigger a new build from the latest commit.
5. Before using the website, apply ALL database migrations (including 0003). Recommended: use the terminal commands below. Alternatively, for a completely fresh database only, execute the SQL files in order in the D1 console if supported; do not mix manual SQL with Wrangler migration tracking.
6. In Worker Settings → Variables and Secrets, add a secret `SETUP_TOKEN` containing a long random value. Never commit it to GitHub. Open `/admin` on the deployed HTTPS site and create the owner account using that token. Remove the token after setup. Configure the real WhatsApp number in Site settings.

## Terminal setup (recommended for migrations)
Install Node.js 22 and open a terminal in the extracted project directory.
```bash
npm ci
npx wrangler login
# Only if the database does not already exist:
npx wrangler d1 create jr_db
# Insert the real database ID into wrangler.jsonc before continuing.
npm run db:migrate:remote
npm run build
npx wrangler deploy
npx wrangler secret put SETUP_TOKEN
```
If Git builds are enabled, use the dashboard to set secrets and trigger builds instead of deploying twice. Optional Turnstile requires `TURNSTILE_SECRET` and a matching public site key.

## Media and orders
Use Admin → Media library → Add image URL. Supply a direct public HTTPS image URL you have permission to use. Choose it in any service, project or page image picker. Replace image URL preserves the media ID. External hosts may block hotlinking or remove images; use reliable authorized sources. Existing local assets remain bundled by Vite. No binary uploads are supported in this edition. Customer orders are saved in D1 and get a reference and private tracking code. WhatsApp opens a prefilled message; the customer presses Send and attaches artwork manually. If no WhatsApp number is configured, the order still saves and staff must contact the customer.

## Local testing
```bash
npm ci
# Copy .dev.vars.example to .dev.vars and set a private setup token.
npm run build
npm run db:migrate:local
npx wrangler dev --local --port 8787 --var COOKIE_SECURE:false
npm test
npm run typecheck
```
Use HTTP only for local testing; production cookies remain secure. Run the Playwright suite against a fresh local database with an owner account. See README.

## Backup and SEO
Export D1 with `npx wrangler d1 export jr_db --remote --output=backup.sql`. Admin JSON backups contain content and image links, not external image bytes. Existing legacy binary files are not migrated; if an older installation has any, preserve them separately before switching. Submit `/sitemap.xml` to Search Console after setting the final domain. Keep business details verified.

## Existing Pages deployment
See START-HERE.md for the Pages Functions bridge and migration instructions. Preserve the existing real D1 ID. The Worker remains the backend; Pages uses the same-origin bridge. The Pages project uses build output `dist` and the `functions` directory at repository root.

## Database-first deployment (current release)
For the existing empty D1 database, use `npm run deploy:ready` as the Worker deploy command after `npm run build`. The script validates the configured ID and applies tracked migrations before deployment, stopping on any error. D1 edit permissions are required. Alternatively use SETUP-WINDOWS.bat with your authenticated account. See START-HERE.md. Never reset an existing database or rerun manually applied schema without checking migration history.
